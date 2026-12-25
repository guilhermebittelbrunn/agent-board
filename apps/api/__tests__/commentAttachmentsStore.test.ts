/** biome-ignore-all lint/style/noMagicNumbers: ids and limits are the fixtures of these cases. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { firestoreQuotaError } from "./firestoreFixtures";

const { fake, deleteObjectsMock } = await vi.hoisted(async () => {
    const { createFakeFirestore } = await import("./fakeFirestore");
    return { fake: createFakeFirestore(), deleteObjectsMock: vi.fn() };
});

vi.mock("@/(shared)/infra/database", () => ({ default: fake.db }));
vi.mock("server-only", () => ({}));
vi.mock("@/(shared)/lib/storage", () => ({
    deleteObjects: (...args: unknown[]) => deleteObjectsMock(...args),
    objectIdOf: (path: string) => path.split("/")[2]?.split(".")[0],
}));
vi.mock("@repo/shared/utils/helpers/log", () => ({ logEvent: vi.fn() }));

const { cardRepository } = await import(
    "@/(shared)/repositories/card.repository"
);
const { cardEventRepository } = await import(
    "@/(shared)/repositories/card-event.repository"
);
const { pendingUploadRepository } = await import(
    "@/(shared)/repositories/pending-upload.repository"
);
const { sweepPendingUploads, UPLOAD_CLEANUP_PER_RUN } = await import(
    "@/(shared)/lib/upload-cleanup"
);

const NOW = new Date("2026-12-20T12:00:00.000Z");
const DUE = new Date("2026-12-19T12:00:00.000Z");
const AUTHOR = { kind: "person" as const, userId: "u1", login: "octo" };
const CARD = {
    id: "b1__a",
    boardId: "b1",
    stageKey: "develop",
    lane: "stage" as const,
} as Parameters<typeof cardEventRepository.appendCommentWithAttachments>[0];

const picture = (id: string) => ({
    id,
    name: `${id}.png`,
    contentType: "image/png" as const,
    size: 10,
});
const pathOf = (id: string) => `uploads/u1/${id}.png`;

function pending(id: string, extra: Record<string, unknown> = {}) {
    fake.seed(`pendingUpload/${id}`, {
        path: pathOf(id),
        ownerId: "u1",
        boardId: "b1",
        removeAfter: DUE,
        removing: false,
        ...extra,
    });
}

const comment = (...ids: string[]) =>
    cardEventRepository.appendCommentWithAttachments(CARD, AUTHOR, {
        markdown: "",
        attachments: ids.map(picture),
    });

beforeEach(() => {
    fake.reset();
    deleteObjectsMock.mockReset().mockResolvedValue(undefined);
    fake.seed("card/b1__a", { boardId: "b1", deletedAt: null });
});

describe("linking an upload", () => {
    it("writes the comment, marks the card and ends the pending record together", async () => {
        pending("f1");

        const event = await comment("f1");

        expect(event).toMatchObject({ attachments: [{ id: "f1" }] });
        expect(fake.documents.get("card/b1__a")?.attachmentEventId).toBe(
            event?.id
        );
        expect(fake.documents.has("pendingUpload/f1")).toBe(false);
        expect(fake.writes.every((write) => write.via === "transaction")).toBe(
            true
        );
    });

    it.each([
        ["another board", { boardId: "b2" }],
        ["another person", { ownerId: "u2" }],
        ["a file being removed", { removing: true }],
    ])("writes nothing when one file is of %s", async (_label, extra) => {
        pending("f1");
        pending("f2", extra);

        expect(await comment("f1", "f2")).toBeNull();
        expect(fake.writes).toHaveLength(0);
    });

    it("refuses a second use of the same file", async () => {
        pending("f1");
        await comment("f1");

        expect(await comment("f1")).toBeNull();
    });

    it("does not create a draft over a file that is gone", async () => {
        const result = await cardRepository.createDraft(
            "b1__new",
            { boardId: "b1" },
            { ownerId: "u1", boardId: "b1", ids: ["f1"] }
        );

        expect(result).toEqual({ ok: false, reason: "attachments" });
        expect(fake.documents.has("card/b1__new")).toBe(false);
    });

    it("finds a picture only on its own card while the comment lives", async () => {
        pending("f1");
        const event = await comment("f1");

        expect(
            await cardEventRepository.findAttachment("b1__a", "f1")
        ).toMatchObject({ path: pathOf("f1") });
        expect(
            await cardEventRepository.findAttachment("b1__b", "f1")
        ).toBeNull();

        await cardEventRepository.removeCommentWithAttachments(
            event as NonNullable<typeof event>,
            [pathOf("f1")]
        );

        expect(
            await cardEventRepository.findAttachment("b1__a", "f1")
        ).toBeNull();
        expect(fake.documents.get("pendingUpload/f1")).toMatchObject({
            removing: true,
        });
    });
});

describe("sweepPendingUploads", () => {
    it("removes a due file and leaves one that is still within its day", async () => {
        pending("old");
        pending("new", { removeAfter: new Date(NOW.getTime() + 1000) });

        expect(await sweepPendingUploads(NOW)).toEqual({
            removed: 1,
            failed: 0,
        });
        expect(deleteObjectsMock).toHaveBeenCalledExactlyOnceWith([
            pathOf("old"),
        ]);
        expect(fake.documents.has("pendingUpload/old")).toBe(false);
        expect(fake.documents.has("pendingUpload/new")).toBe(true);
    });

    it.each([
        [
            "a comment",
            () =>
                fake.seed("cardEvent/e1", {
                    type: "comment",
                    attachmentIds: ["f1"],
                    deletedAt: null,
                }),
        ],
        [
            "a card request",
            () =>
                fake.seed("card/b1__draft", {
                    boardId: "b1",
                    "request.requestedBy.userId": "u1",
                    request: {
                        text: "x",
                        requestedBy: { userId: "u1", login: "octo" },
                        attachments: [{ ...picture("f1"), path: pathOf("f1") }],
                    },
                }),
        ],
        ["the avatar", () => fake.seed("user/u1", { avatar: pathOf("f1") })],
    ])(
        "keeps the object cited by %s and drops only the record",
        async (_label, cite) => {
            pending("f1");
            cite();

            await sweepPendingUploads(NOW);

            expect(deleteObjectsMock).not.toHaveBeenCalled();
            expect(fake.documents.has("pendingUpload/f1")).toBe(false);
        }
    );

    it("spares a file linked after the listing", async () => {
        pending("f1");
        const listDue = pendingUploadRepository.listDue.bind(
            pendingUploadRepository
        );
        const spy = vi
            .spyOn(pendingUploadRepository, "listDue")
            .mockImplementation(async (...args) => {
                const due = await listDue(...args);
                await comment("f1");
                return due;
            });

        await sweepPendingUploads(NOW);

        expect(deleteObjectsMock).not.toHaveBeenCalled();
        spy.mockRestore();
    });

    it("keeps the record when the bucket fails", async () => {
        pending("f1");
        deleteObjectsMock.mockRejectedValue(new Error("down"));

        expect(await sweepPendingUploads(NOW)).toEqual({
            removed: 0,
            failed: 1,
        });
        expect(fake.documents.has("pendingUpload/f1")).toBe(true);
    });

    it("stops on a quota error", async () => {
        pending("f1");
        deleteObjectsMock.mockRejectedValue(firestoreQuotaError());

        await expect(sweepPendingUploads(NOW)).rejects.toBeDefined();
    });

    it("handles a bounded number of files per run", async () => {
        for (let index = 0; index <= UPLOAD_CLEANUP_PER_RUN; index++) {
            pending(`f${index}`);
        }

        expect((await sweepPendingUploads(NOW)).removed).toBe(
            UPLOAD_CLEANUP_PER_RUN
        );
    });
});
