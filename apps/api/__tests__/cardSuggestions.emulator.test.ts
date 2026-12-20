import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/env", () => ({ env: {} }));

const { getFirestoreAdmin } = await import("@repo/auth/server");
const { cardEventRepository } = await import(
    "@/(shared)/repositories/card-event.repository"
);

const RUN_ID = randomUUID();
const BOARD_ID = `emu-suggest-${RUN_ID}`;
const CARD_ID = `${BOARD_ID}__alpha`;
const AT = new Date("2026-12-19T15:00:00.000Z");
const OCTO = { userId: "u1", login: "octo" };
const createdIds: string[] = [];

const db = () => getFirestoreAdmin();

async function createReport() {
    const ref = db().collection("cardEvent").doc();
    createdIds.push(ref.id);
    await ref.set({
        boardId: BOARD_ID,
        cardId: CARD_ID,
        stageKey: "review",
        lane: "stage",
        type: "report",
        author: { kind: "agent", name: "revisor-codigo" },
        markdown: "### Review",
        outcome: "success",
        decisions: null,
        infraPending: null,
        infraPendingDone: null,
        decisionReviews: null,
        suggestions: [
            { title: "Fix the toast", body: "Called twice." },
            { title: "Add a test", body: "No test covers the guard." },
        ],
        suggestionStates: null,
        runId: "r1",
        cycleId: null,
        createdAt: AT,
        updatedAt: AT,
        deletedAt: null,
    });
    await db().collection("card").doc(CARD_ID).set({ updatedAt: AT });
    return ref.id;
}

const reserve = (eventId: string, index: number) =>
    cardEventRepository.updateSuggestionState({
        boardId: BOARD_ID,
        cardId: CARD_ID,
        eventId,
        index,
        at: AT,
        plan: (current) =>
            current === null
                ? {
                      ok: true,
                      next: {
                          status: "drafted",
                          by: OCTO,
                          at: AT,
                          draftSlug: null,
                      },
                  }
                : { ok: false, code: "CARD_SUGGESTION_ALREADY_DECIDED" },
    });

afterAll(async () => {
    await Promise.all(
        createdIds.map((id) => db().collection("cardEvent").doc(id).delete())
    );
    await db().collection("card").doc(CARD_ID).delete();
});

describe("suggestion choices against the Firestore emulator", () => {
    it("lets one of two concurrent reservations win and refuses the other", async () => {
        const eventId = await createReport();

        const results = await Promise.all([
            reserve(eventId, 0),
            reserve(eventId, 0),
        ]);

        expect(results.filter((result) => result.ok)).toHaveLength(1);
        expect(results.filter((result) => !result.ok)).toEqual([
            { ok: false, code: "CARD_SUGGESTION_ALREADY_DECIDED" },
        ]);
    });

    it("keeps the other choices, reads the timestamp as ISO and clears a reservation", async () => {
        const eventId = await createReport();

        await reserve(eventId, 0);
        const second = await reserve(eventId, 1);
        const cleared = await cardEventRepository.updateSuggestionState({
            boardId: BOARD_ID,
            cardId: CARD_ID,
            eventId,
            index: 0,
            at: AT,
            plan: () => ({ ok: true, next: null }),
        });

        expect(second).toMatchObject({
            ok: true,
            event: {
                suggestionStates: {
                    0: { byLogin: "octo", at: AT.toISOString() },
                    1: { status: "drafted" },
                },
            },
        });
        expect(cleared).toMatchObject({ ok: true, changed: true });
        const stored = await db().collection("cardEvent").doc(eventId).get();
        expect(Object.keys(stored.data()?.suggestionStates ?? {})).toEqual([
            "1",
        ]);
    });

    it("refuses an event of another card and an index past the list", async () => {
        const eventId = await createReport();
        const plan = () => ({ ok: true as const, next: null });

        const otherCard = await cardEventRepository.updateSuggestionState({
            boardId: BOARD_ID,
            cardId: `${BOARD_ID}__beta`,
            eventId,
            index: 0,
            at: AT,
            plan,
        });
        const outOfRange = await reserve(eventId, 2);

        expect(otherCard).toEqual({
            ok: false,
            code: "CARD_SUGGESTION_NOT_FOUND",
        });
        expect(outOfRange).toEqual({
            ok: false,
            code: "CARD_SUGGESTION_NOT_FOUND",
        });
    });
});
