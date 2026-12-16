import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/env", () => ({ env: {} }));

const { getFirestoreAdmin } = await import("@repo/auth/server");
const { cardEventRepository } = await import(
    "@/(shared)/repositories/card-event.repository"
);

const RUN_ID = randomUUID();
const BOARD_ID = `emu-cover-${RUN_ID}`;
const CARD_ID = `${BOARD_ID}__alpha`;
const eventIds: string[] = [];

const db = () => getFirestoreAdmin();

const upload = async (label: string) => {
    const eventId = cardEventRepository.newEventId();
    eventIds.push(eventId);
    const result = await cardEventRepository.appendImageArtifact(CARD_ID, {
        eventId,
        write: {
            boardId: BOARD_ID,
            cardId: CARD_ID,
            stageKey: "analyze",
            lane: "stage",
            type: "artifact",
            author: { kind: "agent", name: "planejador-tarefa" },
            runId: RUN_ID,
        },
        image: { contentType: "image/png", label },
        limit: 5,
    });
    return { eventId, result };
};

afterAll(async () => {
    await Promise.all(
        eventIds.map((id) => db().collection("cardEvent").doc(id).delete())
    );
    await db().collection("card").doc(CARD_ID).delete();
    await db().collection("board").doc(BOARD_ID).delete();
});

describe("card cover against the Firestore emulator", () => {
    it("keeps the first picture as the cover while later ones raise the counter", async () => {
        await db().collection("card").doc(CARD_ID).set({
            activeRunId: RUN_ID,
            updatedAt: new Date(),
        });

        const first = await upload("first");
        const second = await upload("second");

        expect(first.result.ok).toBe(true);
        expect(second.result.ok).toBe(true);
        const stored = (
            await db().collection("card").doc(CARD_ID).get()
        ).data();
        expect(stored?.coverImage).toEqual({
            eventId: first.eventId,
            contentType: "image/png",
            label: "first",
        });
        expect(stored?.artifactUploads).toEqual({ runId: RUN_ID, count: 2 });
    });
});
