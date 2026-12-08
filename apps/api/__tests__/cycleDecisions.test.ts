import { parseBoardConfig } from "@repo/kanban-contract";
import type { CardEventDTO } from "@repo/sdk/src/types";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";
import type { CycleRecord } from "@/(shared)/mappers/cycle.mapper";

const AT = "2026-11-27T22:00:00.000Z";
const NOW = new Date("2026-11-27T23:00:00.000Z");

const {
    listByCycleMock,
    findEventMock,
    reviewMock,
    claimMock,
    releaseMock,
    appendMock,
    findCardMock,
    findCycleMock,
    triggerMock,
} = vi.hoisted(() => ({
    listByCycleMock: vi.fn(),
    findEventMock: vi.fn(),
    reviewMock: vi.fn(),
    claimMock: vi.fn(),
    releaseMock: vi.fn(),
    appendMock: vi.fn(),
    findCardMock: vi.fn(),
    findCycleMock: vi.fn(),
    triggerMock: vi.fn(),
}));

vi.mock("@/(shared)/repositories/card-event.repository", () => ({
    cardEventRepository: {
        listByCycle: listByCycleMock,
        findById: findEventMock,
        reviewDecision: reviewMock,
        claimDecisionChanges: claimMock,
        releaseDecisionChanges: releaseMock,
        appendAgentEvent: appendMock,
    },
}));
vi.mock("@/(shared)/repositories/card.repository", () => ({
    cardRepository: { findById: findCardMock },
}));
vi.mock("@/(shared)/repositories/cycle.repository", () => ({
    cycleRepository: { findInBoard: findCycleMock },
}));
vi.mock("@/(shared)/lib/orchestrator/orchestrator", () => ({
    triggerStage: triggerMock,
}));

const { applyDecisionChanges, reviewCycleDecision } = await import(
    "@/(shared)/lib/orchestrator/cycle-decisions"
);

const parsed = parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid);
if (!parsed.success) {
    throw new Error("sample config is invalid");
}
const board = {
    id: "b1",
    config: parsed.data,
    repository: { owner: "o", name: "r" },
    stageSettings: {},
} as unknown as Parameters<typeof applyDecisionChanges>[0];
const [firstStage, secondStage] = parsed.data.stages.map((stage) => stage.key);

const cycle = (overrides: Partial<CycleRecord> = {}) =>
    ({
        id: "c1",
        boardId: "b1",
        status: "finished",
        endReason: "completed",
        options: { until: "pull_request", concurrency: 1, onFailure: "skip" },
        items: [
            {
                slug: "alpha",
                cardId: "b1__alpha",
                title: "Alpha",
                status: "done",
                code: null,
                startedAt: AT,
                endedAt: AT,
            },
        ],
        ...overrides,
    }) as CycleRecord;

const pendingChange = {
    verdict: "change",
    answer: "Use the table.",
    byLogin: "octo",
    at: AT,
    appliedAt: null,
    applyCode: null,
};

const report = (
    id: string,
    stageKey: string,
    reviews: Record<number, unknown>
) =>
    ({
        id,
        boardId: "b1",
        cardId: "b1__alpha",
        stageKey,
        lane: "stage",
        type: "report",
        author: { kind: "agent", name: "a" },
        createdAt: AT,
        updatedAt: AT,
        runId: "r1",
        markdown: "",
        outcome: "success",
        decisions: [
            { decision: `Decision of ${id}`, rule: "spec", product: true },
        ],
        infraPending: [],
        decisionReviews: reviews,
    }) as unknown as CardEventDTO;

const claimOf = (eventId: string, at = AT) => ({
    eventId,
    index: 0,
    answer: "Use the table.",
    by: { userId: "u1", login: "octo" },
    at,
});

beforeEach(() => {
    for (const mock of [
        listByCycleMock,
        findEventMock,
        reviewMock,
        claimMock,
        releaseMock,
        appendMock,
        findCardMock,
        findCycleMock,
        triggerMock,
    ]) {
        mock.mockReset();
    }
    findCardMock.mockResolvedValue({
        id: "b1__alpha",
        boardId: "b1",
        slug: "alpha",
        lane: "stage",
        activeRunId: null,
    });
    triggerMock.mockResolvedValue({ ok: true });
    claimMock.mockImplementation((refs: { eventId: string }[]) =>
        Promise.resolve(refs.map((ref) => claimOf(ref.eventId)))
    );
});

describe("applyDecisionChanges", () => {
    it("sends the card to the earliest stage and writes one answer per report", async () => {
        listByCycleMock.mockResolvedValue([
            report("late", secondStage as string, { 0: pendingChange }),
            report("early", firstStage as string, { 0: pendingChange }),
        ]);

        await applyDecisionChanges(board, cycle(), NOW);

        expect(triggerMock).toHaveBeenCalledWith(
            expect.objectContaining({
                slug: "alpha",
                stageKey: firstStage,
                trigger: "answer",
                by: { userId: "u1", login: "octo" },
            })
        );
        expect(appendMock).toHaveBeenCalledTimes(2);
        expect(appendMock).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({
                type: "answer",
                questionEventId: "early",
                answers: [
                    {
                        question: "Decision of early",
                        header: "decision",
                        choice: { kind: "text", text: "Use the table." },
                    },
                ],
            })
        );
    });

    it("takes the person of the latest review as who sends the card back", async () => {
        listByCycleMock.mockResolvedValue([
            report("a", firstStage as string, { 0: pendingChange }),
            report("b", firstStage as string, { 0: pendingChange }),
        ]);
        claimMock.mockResolvedValue([
            claimOf("a", "2026-11-27T22:10:00.000Z"),
            {
                ...claimOf("b", "2026-11-27T22:20:00.000Z"),
                by: { userId: "u2", login: "maria" },
            },
        ]);

        await applyDecisionChanges(board, cycle(), NOW);

        expect(triggerMock).toHaveBeenCalledWith(
            expect.objectContaining({ by: { userId: "u2", login: "maria" } })
        );
    });

    it("records CYCLE_DECISION_CARD_DONE when the card is in Done", async () => {
        listByCycleMock.mockResolvedValue([
            report("a", firstStage as string, { 0: pendingChange }),
        ]);
        findCardMock.mockResolvedValue({
            id: "b1__alpha",
            lane: "done",
            activeRunId: null,
        });

        await applyDecisionChanges(board, cycle(), NOW);

        expect(releaseMock).toHaveBeenCalledWith(
            [{ eventId: "a", index: 0, stageKey: firstStage }],
            "CYCLE_DECISION_CARD_DONE",
            NOW
        );
        expect(triggerMock).not.toHaveBeenCalled();
    });

    it("hands the change back with the code when the trigger is refused", async () => {
        listByCycleMock.mockResolvedValue([
            report("a", firstStage as string, { 0: pendingChange }),
        ]);
        triggerMock.mockResolvedValue({
            ok: false,
            code: "RUN_EXECUTOR_UNAVAILABLE",
            status: 503,
        });

        await applyDecisionChanges(board, cycle(), NOW);

        expect(releaseMock).toHaveBeenCalledWith(
            [expect.objectContaining({ eventId: "a" })],
            "RUN_EXECUTOR_UNAVAILABLE",
            NOW
        );
    });

    it("ignores applied changes and agreements", async () => {
        listByCycleMock.mockResolvedValue([
            report("a", firstStage as string, {
                0: { ...pendingChange, appliedAt: AT },
            }),
            report("b", firstStage as string, {
                0: { ...pendingChange, verdict: "agree" },
            }),
        ]);

        await applyDecisionChanges(board, cycle(), NOW);

        expect(claimMock).not.toHaveBeenCalled();
        expect(triggerMock).not.toHaveBeenCalled();
    });

    it("does nothing while an item still runs", async () => {
        await applyDecisionChanges(board, cycle({ status: "running" }), NOW);

        expect(listByCycleMock).not.toHaveBeenCalled();
    });

    it("leaves the changes pending after a person's stop, unless asked", async () => {
        listByCycleMock.mockResolvedValue([
            report("a", firstStage as string, { 0: pendingChange }),
        ]);
        const stopped = cycle({ status: "stopped", endReason: "stopped" });

        await applyDecisionChanges(board, stopped, NOW);
        expect(triggerMock).not.toHaveBeenCalled();

        await applyDecisionChanges(board, stopped, NOW, {
            includeStopped: true,
        });
        expect(triggerMock).toHaveBeenCalledTimes(1);
    });
});

describe("reviewCycleDecision", () => {
    const by = { userId: "u1", login: "octo" };
    const change = {
        verdict: "change" as const,
        eventId: "ev1",
        index: 0,
        answer: "Use the table.",
    };
    const run = (input: Parameters<typeof reviewCycleDecision>[0]["input"]) =>
        reviewCycleDecision({
            board,
            cycleId: "c1",
            input,
            by,
            now: NOW,
        });

    beforeEach(() => {
        findCycleMock.mockResolvedValue(cycle());
        findEventMock.mockResolvedValue(
            report("ev1", firstStage as string, {})
        );
        reviewMock.mockResolvedValue({ ok: true });
        listByCycleMock.mockResolvedValue([]);
    });

    it("answers 404 for a cycle outside the board", async () => {
        findCycleMock.mockResolvedValue(null);

        expect(await run(change)).toMatchObject({
            ok: false,
            code: "CYCLE_NOT_FOUND",
            status: 404,
        });
    });

    it("answers 404 for an event that is not a report of the board", async () => {
        findEventMock.mockResolvedValue({
            ...report("ev1", firstStage as string, {}),
            boardId: "other",
        });

        expect(await run(change)).toMatchObject({
            code: "CYCLE_DECISION_NOT_FOUND",
            status: 404,
        });
        expect(reviewMock).not.toHaveBeenCalled();
    });

    it("answers 422 when the stage of the decision left the board", async () => {
        findEventMock.mockResolvedValue(report("ev1", "gone", {}));

        expect(await run(change)).toMatchObject({
            code: "CYCLE_DECISION_STAGE_NOT_FOUND",
            status: 422,
        });
        expect(reviewMock).not.toHaveBeenCalled();
    });

    it("agrees without a stage check and without applying anything", async () => {
        findEventMock.mockResolvedValue(report("ev1", "gone", {}));

        const result = await run({
            verdict: "agree",
            eventId: "ev1",
            index: 0,
        });

        expect(result).toMatchObject({ ok: true });
        expect(reviewMock).toHaveBeenCalledWith(
            expect.objectContaining({
                review: expect.objectContaining({
                    verdict: "agree",
                    answer: null,
                }),
            })
        );
        expect(listByCycleMock).not.toHaveBeenCalled();
    });

    it("passes the repository refusal through as 409", async () => {
        reviewMock.mockResolvedValue({
            ok: false,
            code: "CYCLE_DECISION_ALREADY_APPLIED",
        });

        expect(await run(change)).toMatchObject({
            code: "CYCLE_DECISION_ALREADY_APPLIED",
            status: 409,
        });
    });

    it("keeps the change pending while the cycle holds the board", async () => {
        findCycleMock.mockResolvedValue(cycle({ status: "paused" }));

        await run(change);

        expect(listByCycleMock).not.toHaveBeenCalled();
        expect(triggerMock).not.toHaveBeenCalled();
    });

    it("applies at once on an ended cycle, even one a person stopped", async () => {
        findCycleMock.mockResolvedValue(
            cycle({ status: "stopped", endReason: "stopped" })
        );
        const stored = report("ev1", firstStage as string, {
            0: pendingChange,
        });
        findEventMock.mockResolvedValue(stored);
        listByCycleMock.mockResolvedValue([stored]);

        const result = await run(change);

        expect(triggerMock).toHaveBeenCalledWith(
            expect.objectContaining({ stageKey: firstStage })
        );
        expect(result).toMatchObject({
            ok: true,
            decision: { eventId: "ev1", index: 0, slug: "alpha" },
        });
    });
});
