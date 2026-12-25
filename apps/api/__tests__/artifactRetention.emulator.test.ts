/** biome-ignore-all lint/style/noMagicNumbers: dates and counts of fixtures */
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/env", () => ({
    env: { FIREBASE_STORAGE_BUCKET: "a-real-bucket.firebasestorage.app" },
}));

const { getFirestoreAdmin } = await import("@repo/auth/server");
const { cardRepository } = await import(
    "@/(shared)/repositories/card.repository"
);
const { cardEventRepository } = await import(
    "@/(shared)/repositories/card-event.repository"
);
const { deleteObjects, listObjectPaths, putObject } = await import(
    "@/(shared)/lib/storage"
);

const { pendingUploadRepository } = await import(
    "@/(shared)/repositories/pending-upload.repository"
);
const { sweepPendingUploads } = await import("@/(shared)/lib/upload-cleanup");

const BOARD_ID = `emu-retention-${randomUUID()}`;
const OTHER_BOARD_ID = `${BOARD_ID}-other`;
const CUTOFF = new Date("2026-09-17T04:00:00.000Z");
const OLD = new Date("2026-08-01T10:00:00.000Z");
const RECENT = new Date("2026-12-01T10:00:00.000Z");
const PNG = Buffer.from("not-really-a-png");

const db = () => getFirestoreAdmin();

const cardDoc = (
    boardId: string,
    lane: string,
    movedAt: Date,
    extra: Record<string, unknown> = {}
) => ({
    boardId,
    slug: randomUUID(),
    title: "Card",
    lane,
    movedAt,
    createdAt: movedAt,
    updatedAt: movedAt,
    deletedAt: null,
    ...extra,
});

const imageEventDoc = (cardId: string) => ({
    boardId: BOARD_ID,
    cardId,
    type: "artifact",
    stageKey: "test",
    artifact: { kind: "image", contentType: "image/png", label: "Print" },
    createdAt: OLD,
    updatedAt: OLD,
    deletedAt: null,
});

afterAll(async () => {
    for (const table of ["cardEvent", "card"]) {
        for (const boardId of [BOARD_ID, OTHER_BOARD_ID]) {
            const snapshot = await db()
                .collection(table)
                .where("boardId", "==", boardId)
                .get();
            await Promise.all(snapshot.docs.map((doc) => doc.ref.delete()));
        }
    }
    await deleteObjects(await listObjectPaths(`boards/${BOARD_ID}/`));
});

describe("picture retention against the emulators", () => {
    it("lists only cards of the lane and board that left the flow before the cutoff", async () => {
        const [oldDone, , , , oldDiscarded] = await Promise.all([
            db()
                .collection("card")
                .add(cardDoc(BOARD_ID, "done", OLD)),
            db()
                .collection("card")
                .add(cardDoc(BOARD_ID, "done", RECENT)),
            db()
                .collection("card")
                .add(cardDoc(BOARD_ID, "stage", OLD)),
            db()
                .collection("card")
                .add(cardDoc(OTHER_BOARD_ID, "done", OLD)),
            db()
                .collection("card")
                .add(cardDoc(BOARD_ID, "discarded", OLD)),
        ]);

        const done = await cardRepository.listLeftFlowBefore(
            BOARD_ID,
            "done",
            CUTOFF
        );
        const discarded = await cardRepository.listLeftFlowBefore(
            BOARD_ID,
            "discarded",
            CUTOFF
        );

        expect(done.map((card) => card.id)).toEqual([oldDone?.id]);
        expect(discarded.map((card) => card.id)).toEqual([oldDiscarded?.id]);
    });

    it("marks events as expired and reads the instant back as ISO", async () => {
        const ref = await db()
            .collection("cardEvent")
            .add(imageEventDoc("c-marked"));
        const at = new Date("2026-12-17T04:00:12.000Z");

        await cardEventRepository.markImagesExpired([ref.id], at);

        const [event] = await cardEventRepository.listByCard("c-marked");
        expect(event?.type === "artifact" && event.artifact).toMatchObject({
            kind: "image",
            label: "Print",
            expiredAt: at.toISOString(),
        });
    });

    it("clears the cover only while it still points at the event", async () => {
        const cover = (eventId: string) => ({
            coverImage: { eventId, contentType: "image/png", label: null },
        });
        const kept = await db()
            .collection("card")
            .add(cardDoc(BOARD_ID, "done", OLD, cover("newer")));
        const cleared = await db()
            .collection("card")
            .add(cardDoc(BOARD_ID, "done", OLD, cover("seen")));

        await cardRepository.clearCover(kept.id, "seen", RECENT);
        await cardRepository.clearCover(cleared.id, "seen", RECENT);

        expect((await kept.get()).data()?.coverImage?.eventId).toBe("newer");
        expect((await cleared.get()).data()?.coverImage).toBeNull();
    });

    it("deletes the listed objects and leaves another card's picture", async () => {
        const target = `boards/${BOARD_ID}/cards/c1/artifacts/e1.png`;
        const other = `boards/${BOARD_ID}/cards/c2/artifacts/e2.png`;
        await putObject(target, PNG, "image/png");
        await putObject(other, PNG, "image/png");

        await deleteObjects([target, `boards/${BOARD_ID}/cards/c1/gone.png`]);

        const paths = await listObjectPaths(`boards/${BOARD_ID}/`);
        expect(paths).not.toContain(target);
        expect(paths).toContain(other);
    });
});

describe("unlinked uploads against the emulators", () => {
    const owner = `emu-owner-${randomUUID()}`;
    const upload = async () => {
        const id = randomUUID();
        const path = `uploads/${owner}/${id}.png`;
        await pendingUploadRepository.register({
            path,
            ownerId: owner,
            boardId: BOARD_ID,
            removeAfter: OLD,
        });
        await putObject(path, PNG, "image/png");
        return { id, path };
    };
    const link = (id: string, cardId: string) =>
        cardEventRepository.appendCommentWithAttachments(
            {
                id: cardId,
                boardId: BOARD_ID,
                stageKey: null,
                lane: "tasks",
            } as never,
            { kind: "person", userId: owner, login: "octo" },
            {
                markdown: "",
                attachments: [
                    { id, name: "a.png", contentType: "image/png", size: 1 },
                ],
            }
        );

    afterAll(async () => {
        await deleteObjects(await listObjectPaths(`uploads/${owner}/`));
    });

    it("deletes the unlinked object, keeps the linked one and finds it by id", async () => {
        const card = await db()
            .collection("card")
            .add(cardDoc(BOARD_ID, "tasks", RECENT));
        const linked = await upload();
        const loose = await upload();
        expect(await link(linked.id, card.id)).not.toBeNull();

        await sweepPendingUploads(new Date());

        const paths = await listObjectPaths(`uploads/${owner}/`);
        expect(paths).toContain(linked.path);
        expect(paths).not.toContain(loose.path);
        expect(
            await cardEventRepository.findAttachment(card.id, linked.id)
        ).toMatchObject({ path: linked.path });
    });

    it("lets only one of two concurrent links of a file through", async () => {
        const card = await db()
            .collection("card")
            .add(cardDoc(BOARD_ID, "tasks", RECENT));
        const { id } = await upload();

        const results = await Promise.all([
            link(id, card.id),
            link(id, card.id),
        ]);

        expect(results.filter((event) => event !== null)).toHaveLength(1);
    });
});
