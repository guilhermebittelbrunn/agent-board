import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/env", () => ({ env: {} }));

const { getFirestoreAdmin } = await import("@repo/auth/server");
const { cardEventRepository } = await import(
    "@/(shared)/repositories/card-event.repository"
);

const RUN_ID = randomUUID();
const BOARD_ID = `emu-decisions-${RUN_ID}`;
const CYCLE_ID = `cycle-${RUN_ID}`;
const AT = new Date("2026-11-27T22:00:00.000Z");
const OCTO = { userId: "u1", login: "octo" };
const createdIds: string[] = [];

const db = () => getFirestoreAdmin();

async function createReport(overrides: Record<string, unknown> = {}) {
    const ref = db().collection("cardEvent").doc();
    createdIds.push(ref.id);
    await ref.set({
        boardId: BOARD_ID,
        cardId: `${BOARD_ID}__alpha`,
        stageKey: "analyze",
        lane: "stage",
        type: "report",
        author: { kind: "agent", name: "planejador-tarefa" },
        markdown: "### Analyze",
        outcome: "success",
        decisions: [
            { decision: "First", rule: "spec", product: true },
            { decision: "Second", rule: "least_impact", product: true },
        ],
        infraPending: ["Set the env."],
        decisionReviews: null,
        runId: "r1",
        cycleId: CYCLE_ID,
        createdAt: AT,
        updatedAt: AT,
        deletedAt: null,
        ...overrides,
    });
    return ref.id;
}

const review = (verdict: "agree" | "change", answer: string | null) => ({
    verdict,
    answer,
    by: OCTO,
    at: AT,
    appliedAt: null,
    applyCode: null,
});

afterAll(async () => {
    await Promise.all(
        createdIds.map((id) => db().collection("cardEvent").doc(id).delete())
    );
});

describe("decision reviews against the Firestore emulator", () => {
    it("stores reviews per index, claims a change once and keeps it final once applied", async () => {
        const eventId = await createReport();
        const input = { boardId: BOARD_ID, cycleId: CYCLE_ID, eventId };

        const agreed = await cardEventRepository.reviewDecision({
            ...input,
            index: 0,
            review: review("agree", null),
        });
        const changed = await cardEventRepository.reviewDecision({
            ...input,
            index: 1,
            review: review("change", "Use the table."),
        });

        expect(agreed.ok).toBe(true);
        expect(changed).toMatchObject({
            ok: true,
            event: {
                decisionReviews: {
                    0: { verdict: "agree", byLogin: "octo" },
                    1: { verdict: "change", answer: "Use the table." },
                },
            },
        });

        const refs = [
            { eventId, index: 0 },
            { eventId, index: 1 },
        ];
        const claimed = await cardEventRepository.claimDecisionChanges(
            refs,
            AT
        );
        const again = await cardEventRepository.claimDecisionChanges(refs, AT);

        expect(claimed).toMatchObject([
            { eventId, index: 1, answer: "Use the table.", by: OCTO },
        ]);
        expect(again).toEqual([]);
        expect(
            await cardEventRepository.reviewDecision({
                ...input,
                index: 1,
                review: review("agree", null),
            })
        ).toEqual({ ok: false, code: "CYCLE_DECISION_ALREADY_APPLIED" });

        await cardEventRepository.releaseDecisionChanges(
            [{ eventId, index: 1 }],
            "CARD_RUN_ACTIVE",
            AT
        );
        const stored = await cardEventRepository.findById(eventId);
        expect(stored).toMatchObject({
            decisionReviews: {
                1: { appliedAt: null, applyCode: "CARD_RUN_ACTIVE" },
            },
        });
    });

    it("refuses an event of another cycle or an index past the decisions", async () => {
        const eventId = await createReport();

        expect(
            await cardEventRepository.reviewDecision({
                boardId: BOARD_ID,
                cycleId: "other-cycle",
                eventId,
                index: 0,
                review: review("agree", null),
            })
        ).toEqual({ ok: false, code: "CYCLE_DECISION_NOT_FOUND" });
        expect(
            await cardEventRepository.reviewDecision({
                boardId: BOARD_ID,
                cycleId: CYCLE_ID,
                eventId,
                index: 2,
                review: review("agree", null),
            })
        ).toEqual({ ok: false, code: "CYCLE_DECISION_NOT_FOUND" });
    });
});
