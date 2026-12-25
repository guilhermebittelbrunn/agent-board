import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/env", () => ({ env: {} }));

const { getFirestoreAdmin } = await import("@repo/auth/server");
const { cardEventRepository } = await import(
    "@/(shared)/repositories/card-event.repository"
);

const RUN_ID = randomUUID();
const BOARD_ID = `emu-once-${RUN_ID}`;
const CARD_ID = `${BOARD_ID}__alpha`;
const EVENT_ID = `pr-review_${CARD_ID}_12_1`;

const db = () => getFirestoreAdmin();

afterAll(async () => {
    await Promise.all([
        db().collection("cardEvent").doc(EVENT_ID).delete(),
        db().collection("card").doc(CARD_ID).delete(),
        db().collection("board").doc(BOARD_ID).delete(),
    ]);
});

describe("an agent event with a fixed id, on the Firestore emulator", () => {
    it("is written once when two calls race", async () => {
        await db().collection("card").doc(CARD_ID).set({ boardId: BOARD_ID });
        const append = (markdown: string) =>
            cardEventRepository.appendAgentEvent(
                { id: CARD_ID },
                {
                    boardId: BOARD_ID,
                    cardId: CARD_ID,
                    stageKey: "pr",
                    lane: "stage",
                    author: { kind: "agent", name: "agent-board" },
                    type: "update",
                    markdown,
                },
                { eventId: EVENT_ID }
            );

        const results = await Promise.all([append("first"), append("second")]);
        const stored = await db()
            .collection("cardEvent")
            .where("boardId", "==", BOARD_ID)
            .get();
        await append("third");

        expect(results.map((result) => result.ok)).toEqual([true, true]);
        expect(stored.size).toBe(1);
        const after = await db().collection("cardEvent").doc(EVENT_ID).get();
        expect(after.data()?.markdown).toBe(stored.docs[0]?.data().markdown);
    });
});
