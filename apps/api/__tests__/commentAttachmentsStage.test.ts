/** biome-ignore-all lint/style/noMagicNumbers: ids and sizes are the fixtures of these cases. */
import type { CardEventDTO } from "@repo/sdk/src/types";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { fake } = await vi.hoisted(async () => {
    const { createFakeFirestore } = await import("./fakeFirestore");
    return { fake: createFakeFirestore() };
});

vi.mock("@/(shared)/infra/database", () => ({ default: fake.db }));
vi.mock("server-only", () => ({}));
vi.mock("@/(shared)/lib/github/github-client", () => ({
    getGithubClient: () => null,
}));

const { runRepository } = await import(
    "@/(shared)/repositories/run.repository"
);
const { cardRepository } = await import(
    "@/(shared)/repositories/card.repository"
);
const { cardEventRepository } = await import(
    "@/(shared)/repositories/card-event.repository"
);
const { cardMapper, toCardDTO } = await import(
    "@/(shared)/mappers/card.mapper"
);
const { cardEventMapper } = await import(
    "@/(shared)/mappers/card-event.mapper"
);
const { feedbackOf } = await import(
    "@/(shared)/lib/agent-contract/agent-card-view"
);

const CARD_ID = "b1__a";
const PICTURE = {
    id: "f1",
    name: "f1.png",
    contentType: "image/png" as const,
    size: 10,
};
const FEEDBACK = {
    markdown: "",
    attachments: [PICTURE],
    author: { kind: "person" as const, userId: "u1", login: "octo" },
};
const AT = new Date("2026-12-20T12:00:00.000Z");

const plan = () =>
    ({
        ok: true,
        run: { boardId: "b1", cardId: CARD_ID, stageKey: "develop" },
        card: { updatedAt: AT },
    }) as unknown as ReturnType<
        Parameters<typeof runRepository.enqueueOnCard>[1]
    >;

const pending = (extra: Record<string, unknown> = {}) =>
    fake.seed("pendingUpload/f1", {
        path: "uploads/u1/f1.png",
        ownerId: "u1",
        boardId: "b1",
        removeAfter: AT,
        removing: false,
        ...extra,
    });

const written = (collection: string) =>
    fake.writes.filter((write) => write.path.startsWith(`${collection}/`));

beforeEach(() => {
    fake.reset();
    fake.seed(`card/${CARD_ID}`, { boardId: "b1", deletedAt: null });
});

describe("a stage request with pictures", () => {
    it("records the event, marks the card and consumes the upload in the queueing transaction", async () => {
        pending();

        const result = await runRepository.enqueueOnCard(
            CARD_ID,
            plan,
            FEEDBACK
        );

        expect(result.ok).toBe(true);
        const [event] = written("cardEvent");
        expect(event?.data).toMatchObject({
            type: "comment",
            markdown: "",
            attachmentIds: ["f1"],
        });
        expect(fake.documents.get(`card/${CARD_ID}`)?.attachmentEventId).toBe(
            event?.path.split("/")[1]
        );
        expect(fake.documents.has("pendingUpload/f1")).toBe(false);
        expect(fake.writes.every((write) => write.via === "transaction")).toBe(
            true
        );
    });

    it.each([
        ["of another person", { ownerId: "u2" }],
        ["of another board", { boardId: "b2" }],
        ["being removed", { removing: true }],
    ])("writes nothing over a file %s", async (_label, extra) => {
        pending(extra);

        const result = await runRepository.enqueueOnCard(
            CARD_ID,
            plan,
            FEEDBACK
        );

        expect(result).toMatchObject({
            ok: false,
            code: "CARD_COMMENT_ATTACHMENT_INVALID",
            status: 422,
        });
        expect(fake.writes).toHaveLength(0);
    });

    it("keeps the upload free when the plan refuses the run", async () => {
        pending();

        const result = await runRepository.enqueueOnCard(
            CARD_ID,
            () => ({ ok: false, code: "CARD_RUN_ACTIVE", status: 409 }),
            FEEDBACK
        );

        expect(result).toMatchObject({ ok: false, code: "CARD_RUN_ACTIVE" });
        expect(fake.writes).toHaveLength(0);
        expect(fake.documents.has("pendingUpload/f1")).toBe(true);
    });
});

describe("a draft created with an attachment", () => {
    it("consumes the pending record with the card, so the cleanup cannot take the file", async () => {
        pending();

        const result = await cardRepository.createDraft(
            "b1__new",
            { boardId: "b1", slug: "new" },
            { ownerId: "u1", boardId: "b1", ids: ["f1"] }
        );

        expect(result.ok).toBe(true);
        expect(fake.documents.has("card/b1__new")).toBe(true);
        expect(fake.documents.has("pendingUpload/f1")).toBe(false);
    });

    it("leaves the upload pending when the slug is taken", async () => {
        pending();

        const result = await cardRepository.createDraft(
            CARD_ID,
            { boardId: "b1" },
            { ownerId: "u1", boardId: "b1", ids: ["f1"] }
        );

        expect(result).toEqual({ ok: false, reason: "taken" });
        expect(fake.documents.has("pendingUpload/f1")).toBe(true);
    });
});

describe("findAttachment", () => {
    it("does not find a picture that expired", async () => {
        fake.seed("cardEvent/e1", {
            type: "comment",
            cardId: CARD_ID,
            author: FEEDBACK.author,
            attachments: [PICTURE],
            attachmentIds: ["f1"],
            attachmentsExpiredAt: AT,
            createdAt: AT,
            updatedAt: AT,
            deletedAt: null,
        });

        expect(
            await cardEventRepository.findAttachment(CARD_ID, "f1")
        ).toBeNull();
    });
});

describe("stored documents and what leaves them", () => {
    it("reads a comment written before pictures as having none", () => {
        const event = cardEventMapper.toDTO({
            id: "e1",
            type: "comment",
            markdown: "old",
            author: FEEDBACK.author,
            createdAt: AT,
            updatedAt: AT,
        });

        expect(event).toMatchObject({ markdown: "old", attachments: [] });
    });

    it("keeps the retention marker out of the card sent to the app", () => {
        const record = cardMapper.toDTO({
            id: CARD_ID,
            boardId: "b1",
            attachmentEventId: "e1",
        });

        expect(record.attachmentEventId).toBe("e1");
        expect(toCardDTO(record)).not.toHaveProperty("attachmentEventId");
    });
});

describe("feedbackOf with pictures", () => {
    const run = (id: string, queuedAt: string, trigger: string) =>
        ({
            id,
            stageKey: "develop",
            trigger,
            queuedAt,
            finishedAt: null,
        }) as Parameters<typeof feedbackOf>[0]["run"];
    const comment = (
        id: string,
        runId: string | null,
        { markdown = "", expiredAt = null as string | null } = {}
    ): CardEventDTO => ({
        id,
        boardId: "b1",
        cardId: CARD_ID,
        stageKey: "develop",
        lane: "stage",
        author: FEEDBACK.author,
        runId,
        createdAt: AT.toISOString(),
        updatedAt: AT.toISOString(),
        type: "comment",
        markdown,
        editedAt: null,
        delivery: null,
        attachments: [{ ...PICTURE, previewUrl: "https://signed", expiredAt }],
    });
    const origin = run("r1", "2026-12-20T13:00:00.000Z", "rerun");

    it.each(["retry", "answer"])(
        "carries the pictures of the request into a %s, without links or paths",
        (trigger) => {
            const current = run("r2", "2026-12-20T14:00:00.000Z", trigger);

            const feedback = feedbackOf({
                run: current,
                runs: [origin, current],
                events: [comment("e1", "r1")],
                steerers: new Set(["u1"]),
            });

            expect(feedback.request?.attachments).toEqual([PICTURE]);
            expect(feedback.request?.text).toBe("");
        }
    );

    it("drops expired pictures, and the item that had nothing else", () => {
        const expiredAt = AT.toISOString();
        const feedback = feedbackOf({
            run: origin,
            runs: [origin],
            events: [
                comment("e1", "r1", { expiredAt }),
                comment("e2", null, { expiredAt }),
                comment("e3", null, { expiredAt, markdown: "still here" }),
            ],
            steerers: new Set(["u1"]),
        });

        expect(feedback.request).toBeNull();
        expect(feedback.comments).toMatchObject([
            { eventId: "e3", attachments: [] },
        ]);
    });
});
