import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/env", () => ({ env: {} }));

const { getFirestoreAdmin } = await import("@repo/auth/server");
const { cardEventRepository } = await import(
    "@/(shared)/repositories/card-event.repository"
);

const RUN_ID = randomUUID();
const BOARD_ID = `emu-infra-${RUN_ID}`;
const CARD_ID = `${BOARD_ID}__alpha`;
const AT = new Date("2026-12-10T16:00:00.000Z");
const OCTO = { userId: "u1", login: "octo" };
const createdIds: string[] = [];

const db = () => getFirestoreAdmin();

async function createReport() {
    const ref = db().collection("cardEvent").doc();
    createdIds.push(ref.id);
    await ref.set({
        boardId: BOARD_ID,
        cardId: CARD_ID,
        stageKey: "analyze",
        lane: "stage",
        type: "report",
        author: { kind: "agent", name: "planejador-tarefa" },
        markdown: "### Analyze",
        outcome: "success",
        decisions: null,
        infraPending: ["Set the env.", "Publish the rule."],
        infraPendingDone: null,
        decisionReviews: null,
        runId: "r1",
        cycleId: null,
        createdAt: AT,
        updatedAt: AT,
        deletedAt: null,
    });
    await db().collection("card").doc(CARD_ID).set({ updatedAt: AT });
    return ref.id;
}

afterAll(async () => {
    await Promise.all(
        createdIds.map((id) => db().collection("cardEvent").doc(id).delete())
    );
    await db().collection("card").doc(CARD_ID).delete();
});

describe("infra pending marks against the Firestore emulator", () => {
    it("keeps the other marks, reads the timestamp as ISO and writes nothing on a repeat", async () => {
        const eventId = await createReport();
        const input = { boardId: BOARD_ID, cardId: CARD_ID, eventId, by: OCTO };

        const first = await cardEventRepository.setInfraPendingDone({
            ...input,
            index: 0,
            done: true,
            at: AT,
        });
        const second = await cardEventRepository.setInfraPendingDone({
            ...input,
            index: 1,
            done: true,
            at: AT,
        });
        const repeat = await cardEventRepository.setInfraPendingDone({
            ...input,
            index: 1,
            done: true,
            at: AT,
        });
        const reopened = await cardEventRepository.setInfraPendingDone({
            ...input,
            index: 0,
            done: false,
            at: AT,
        });

        expect(first).toMatchObject({ ok: true, changed: true });
        expect(second).toMatchObject({ ok: true, changed: true });
        expect(repeat).toMatchObject({ ok: true, changed: false });
        expect(reopened).toMatchObject({
            ok: true,
            changed: true,
            event: {
                infraPendingDone: {
                    1: { byLogin: "octo", at: AT.toISOString() },
                },
            },
        });
        const stored = await db().collection("cardEvent").doc(eventId).get();
        expect(Object.keys(stored.data()?.infraPendingDone ?? {})).toEqual([
            "1",
        ]);
    });

    it("refuses an event of another card and an index past the list", async () => {
        const eventId = await createReport();
        const base = {
            boardId: BOARD_ID,
            eventId,
            done: true,
            by: OCTO,
            at: AT,
        };

        const otherCard = await cardEventRepository.setInfraPendingDone({
            ...base,
            cardId: `${BOARD_ID}__beta`,
            index: 0,
        });
        const outOfRange = await cardEventRepository.setInfraPendingDone({
            ...base,
            cardId: CARD_ID,
            index: 2,
        });

        expect(otherCard).toEqual({
            ok: false,
            code: "CARD_INFRA_PENDING_NOT_FOUND",
        });
        expect(outOfRange).toEqual({
            ok: false,
            code: "CARD_INFRA_PENDING_NOT_FOUND",
        });
    });
});
