import { parseBoardConfig } from "@repo/kanban-contract";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";

const { finishOnCardMock, appendAgentEventMock, ensurePullRequestMock } =
    vi.hoisted(() => ({
        finishOnCardMock: vi.fn(),
        appendAgentEventMock: vi.fn(),
        ensurePullRequestMock: vi.fn(),
    }));

vi.mock("@/(shared)/repositories/cycle.repository", () => ({
    cycleRepository: {},
}));
vi.mock("@/(shared)/lib/board-notifications", () => ({
    notifyStageResult: vi.fn(),
    notifyDiscoveryFinished: vi.fn(),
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
        listActiveByBoard: () => Promise.resolve([]),
    },
}));

vi.mock("@/(shared)/repositories/card.repository", () => ({
    cardRepository: { findById: () => Promise.resolve(null) },
}));

vi.mock("@/(shared)/repositories/card-event.repository", () => ({
    cardEventRepository: {
        appendAgentEvent: (...args: unknown[]) => appendAgentEventMock(...args),
    },
}));

vi.mock("@/(shared)/lib/pull-request/pull-request-open", () => ({
    ensurePullRequest: (...args: unknown[]) => ensurePullRequestMock(...args),
}));

vi.mock("@/(shared)/lib/orchestrator/executor", () => ({
    getStageExecutor: () => null,
}));

vi.mock("@/(shared)/lib/orchestrator/executor-choice", () => ({
    executorsForRuns: vi.fn(),
    chooseExecutorFor: vi.fn(),
}));

const { completeRun } = await import(
    "@/(shared)/lib/orchestrator/orchestrator"
);

const config = parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid).data;
if (config === undefined) {
    throw new Error("sample board.yml must parse");
}
const board = {
    id: "b1",
    config,
    stageSettings: {},
} as unknown as Parameters<typeof completeRun>[0]["board"];

const FIRST_RETRY_WAIT_MS = 30_000;

const finished = (next: unknown, retries: number) => ({
    ignored: false,
    cardId: "b1__search-cards",
    lane: "stage",
    retries,
    nextRunId: next === null ? null : "r2",
    next,
    cycle: null,
});

beforeEach(() => {
    for (const mock of [
        finishOnCardMock,
        appendAgentEventMock,
        ensurePullRequestMock,
    ]) {
        mock.mockReset();
    }
});

describe("completeRun after a failed stage", () => {
    it("writes the attempt on the timeline and does not open a pull request", async () => {
        finishOnCardMock.mockResolvedValue(
            finished(
                {
                    id: "r2",
                    stageKey: "test",
                    trigger: "retry",
                    triggeredBy: { userId: "u1", login: "octo" },
                },
                1
            )
        );

        await completeRun({
            board,
            runId: "r1",
            outcome: "failed",
            endReason: "agent",
        });

        expect(appendAgentEventMock).toHaveBeenCalledTimes(1);
        expect(appendAgentEventMock).toHaveBeenCalledWith(
            expect.objectContaining({
                id: "b1__search-cards",
                stageKey: "test",
            }),
            expect.objectContaining({
                markdown: expect.stringContaining(
                    `Tentativa 2 de ${config.limits.maxStageRetries + 1}`
                ),
            })
        );
        expect(ensurePullRequestMock).not.toHaveBeenCalled();
    });

    it("says why the run repeats, when it comes back and counts the board's own limit", async () => {
        const now = new Date("2026-11-30T10:00:00.000Z");
        finishOnCardMock.mockResolvedValue({
            ...finished(
                {
                    id: "r2",
                    stageKey: "test",
                    trigger: "retry",
                    triggeredBy: { userId: "u1", login: "octo" },
                },
                1
            ),
            nextNotBefore: new Date(now.getTime() + FIRST_RETRY_WAIT_MS),
        });

        await completeRun({
            board: {
                ...board,
                flowSettings: {
                    maxStageRetries: { value: 3, source: "board", yml: 2 },
                    autoResolveConflicts: {
                        value: true,
                        source: "yml",
                        yml: true,
                    },
                },
            },
            runId: "r1",
            outcome: "failed",
            endReason: "no_runner",
            summary: "### Falhou",
            now,
        });

        expect(finishOnCardMock).toHaveBeenCalledWith(
            expect.objectContaining({ summary: "### Falhou" })
        );
        expect(appendAgentEventMock).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({
                markdown:
                    "Tentativa 2 de 4: nenhum runner pegou a execução anterior. O board dispara a etapa de novo em 30 s.",
            })
        );
    });

    it("says the runner stopped responding when it lost the previous run", async () => {
        const now = new Date("2026-11-30T10:00:00.000Z");
        finishOnCardMock.mockResolvedValue({
            ...finished(
                {
                    id: "r2",
                    stageKey: "test",
                    trigger: "retry",
                    triggeredBy: { userId: "u1", login: "octo" },
                },
                1
            ),
            nextNotBefore: new Date(now.getTime() + FIRST_RETRY_WAIT_MS),
        });

        await completeRun({
            board,
            runId: "r1",
            outcome: "failed",
            endReason: "runner_lost",
            now,
        });

        expect(appendAgentEventMock).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({
                markdown: expect.stringContaining(
                    "o runner parou de responder na execução anterior."
                ),
            })
        );
    });

    it("writes no attempt when the card stays failed", async () => {
        finishOnCardMock.mockResolvedValue(finished(null, 1));

        await completeRun({
            board,
            runId: "r1",
            outcome: "failed",
            endReason: "turn_limit",
        });

        expect(appendAgentEventMock).not.toHaveBeenCalled();
    });
});

describe("completeRun after a usage limit", () => {
    const now = new Date("2026-11-30T10:00:00.000Z");
    const TWO_HOURS_MS = 7_200_000;
    const queuedAfterLimit = () =>
        finishOnCardMock.mockResolvedValue({
            ...finished(
                {
                    id: "r2",
                    stageKey: "test",
                    trigger: "usage_limit",
                    triggeredBy: { userId: "u1", login: "octo" },
                },
                1
            ),
            nextNotBefore: new Date(now.getTime() + TWO_HOURS_MS),
        });

    it("keeps the reset time on the closed run and says when the stage comes back", async () => {
        queuedAfterLimit();
        const resetAt = "2026-11-30T11:55:00.000Z";

        await completeRun({
            board,
            runId: "r1",
            outcome: "failed",
            endReason: "usage_limited",
            usageResetAt: resetAt,
            now,
        });

        expect(finishOnCardMock).toHaveBeenCalledWith(
            expect.objectContaining({
                close: expect.objectContaining({
                    endReason: "usage_limited",
                    usageResetAt: new Date(resetAt),
                }),
            })
        );
        expect(appendAgentEventMock).toHaveBeenCalledTimes(1);
        expect(appendAgentEventMock).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({
                markdown:
                    "O limite de uso do Claude acabou. A etapa roda de novo sozinha em 2 h, depois do reset, sem contar como tentativa.",
            })
        );
        expect(ensurePullRequestMock).not.toHaveBeenCalled();
    });

    it("says the message gave no time when none came", async () => {
        queuedAfterLimit();

        await completeRun({
            board,
            runId: "r1",
            outcome: "failed",
            endReason: "usage_limited",
            now,
        });

        expect(appendAgentEventMock).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({
                markdown: expect.stringContaining(
                    "a mensagem não disse quando volta"
                ),
            })
        );
    });

    it("writes no wait when the card ends failed", async () => {
        finishOnCardMock.mockResolvedValue(finished(null, 1));

        await completeRun({
            board,
            runId: "r1",
            outcome: "failed",
            endReason: "usage_limited",
            now,
        });

        expect(appendAgentEventMock).not.toHaveBeenCalled();
    });
});
