import { parseBoardConfig } from "@repo/kanban-contract";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";

const {
    finishOnCardMock,
    finishDiscoveryMock,
    notifyStageResultMock,
    notifyDiscoveryFinishedMock,
} = vi.hoisted(() => ({
    finishOnCardMock: vi.fn(),
    finishDiscoveryMock: vi.fn(),
    notifyStageResultMock: vi.fn(),
    notifyDiscoveryFinishedMock: vi.fn(),
}));

vi.mock("@/(shared)/repositories/cycle.repository", () => ({
    cycleRepository: {},
}));
vi.mock("@/(shared)/lib/board-notifications", () => ({
    notifyStageResult: (...args: unknown[]) => notifyStageResultMock(...args),
    notifyDiscoveryFinished: (...args: unknown[]) =>
        notifyDiscoveryFinishedMock(...args),
    notifyCycleFinished: vi.fn(),
    notifyPullRequest: vi.fn(),
}));

vi.mock("@/(shared)/lib/backlog-audit/backlog-audit-pull-request", () => ({
    openAuditPullRequest: vi.fn(),
}));
vi.mock("@/(shared)/repositories/discovery.repository", () => ({
    discoveryRepository: {
        findById: vi.fn(),
        listByBoard: vi.fn(),
        addProposal: vi.fn(),
        updateProposal: vi.fn(),
    },
}));

vi.mock("@/(shared)/lib/orchestrator/cycle", () => ({
    onCycleItemSettled: vi.fn(),
}));

vi.mock("@/(shared)/repositories/run.repository", () => ({
    runRepository: {
        finishOnCard: (...args: unknown[]) => finishOnCardMock(...args),
        finishDiscovery: (...args: unknown[]) => finishDiscoveryMock(...args),
        listActiveByBoard: () => Promise.resolve([]),
    },
}));

vi.mock("@/(shared)/repositories/card.repository", () => ({
    cardRepository: { findById: () => Promise.resolve(null) },
}));

vi.mock("@/(shared)/repositories/card-event.repository", () => ({
    cardEventRepository: { appendAgentEvent: vi.fn() },
}));

vi.mock("@/(shared)/lib/pull-request/pull-request-open", () => ({
    ensurePullRequest: vi.fn(),
}));

vi.mock("@/(shared)/lib/orchestrator/executor", () => ({
    getStageExecutor: () => null,
}));

vi.mock("@/(shared)/lib/orchestrator/executor-choice", () => ({
    executorsForRuns: vi.fn(),
    chooseExecutorFor: vi.fn(),
}));

const { completeRun, completeDiscoveryRun } = await import(
    "@/(shared)/lib/orchestrator/orchestrator"
);

const config = parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid).data;
if (config === undefined) {
    throw new Error("sample board.yml must parse");
}
const board = {
    id: "b1",
    name: "sample-app",
    config,
    stageSettings: {},
} as unknown as Parameters<typeof completeRun>[0]["board"];

const BOARD_RETRY_OVERRIDE = 3;

const finishedCard = {
    ignored: false,
    cardId: "b1__search-cards",
    lane: "stage",
    retries: 0,
    nextRunId: null,
    next: null,
    cycle: null,
};

beforeEach(() => {
    for (const mock of [
        finishOnCardMock,
        finishDiscoveryMock,
        notifyStageResultMock,
        notifyDiscoveryFinishedMock,
    ]) {
        mock.mockReset();
    }
});

describe("completeRun notifications", () => {
    it("hands the stage result to the notifier with the board's effective retry limit", async () => {
        finishOnCardMock.mockResolvedValue(finishedCard);

        await completeRun({
            board: {
                ...board,
                flowSettings: {
                    maxStageRetries: {
                        value: BOARD_RETRY_OVERRIDE,
                        source: "board",
                        yml: 2,
                    },
                    autoResolveConflicts: {
                        value: true,
                        source: "yml",
                        yml: true,
                    },
                },
            },
            runId: "r1",
            outcome: "failed",
            endReason: "agent",
        });

        expect(notifyStageResultMock).toHaveBeenCalledTimes(1);
        expect(notifyStageResultMock).toHaveBeenCalledWith(
            expect.objectContaining({
                board: expect.objectContaining({ id: "b1" }),
                maxStageRetries: BOARD_RETRY_OVERRIDE,
                runId: "r1",
                outcome: "failed",
                result: finishedCard,
            })
        );
    });

    it("does not notify a run the card already closed", async () => {
        finishOnCardMock.mockResolvedValue({ ignored: true });

        const result = await completeRun({
            board,
            runId: "r1",
            outcome: "success",
            endReason: "agent",
        });

        expect(result).toEqual({ ignored: true });
        expect(notifyStageResultMock).not.toHaveBeenCalled();
    });
});

describe("completeDiscoveryRun notifications", () => {
    it("announces the finished discovery with its outcome", async () => {
        finishDiscoveryMock.mockResolvedValue({
            ignored: false,
            discoveryId: "d1",
        });

        await completeDiscoveryRun({
            board,
            runId: "r9",
            outcome: "success",
            endReason: "agent",
            summary: null,
        });

        expect(notifyDiscoveryFinishedMock).toHaveBeenCalledWith({
            board,
            discoveryId: "d1",
            outcome: "success",
        });
    });

    it("does not notify a discovery run that was already closed", async () => {
        finishDiscoveryMock.mockResolvedValue({ ignored: true });

        await completeDiscoveryRun({
            board,
            runId: "r9",
            outcome: "failed",
            endReason: "runner_outdated",
            summary: null,
        });

        expect(notifyDiscoveryFinishedMock).not.toHaveBeenCalled();
    });
});
