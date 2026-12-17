import { parseBoardConfig } from "@repo/kanban-contract";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";
import { runFixture } from "./runnerFixtures";

const { findRunMock, finishMock, openPullRequestMock } = vi.hoisted(() => ({
    findRunMock: vi.fn(),
    finishMock: vi.fn(),
    openPullRequestMock: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/(shared)/infra/database", () => ({ default: {} }));
vi.mock("@/(shared)/lib/orchestrator/cycle", () => ({
    onCycleItemSettled: vi.fn(),
}));
vi.mock("@/(shared)/repositories/run.repository", () => ({
    runRepository: {
        findById: (...args: unknown[]) => findRunMock(...args),
        finishBacklogAudit: (...args: unknown[]) => finishMock(...args),
        listActiveByBoard: () => Promise.resolve([]),
        reconcileActiveCount: vi.fn(),
        promote: () => Promise.resolve([]),
    },
}));
vi.mock("@/(shared)/repositories/card.repository", () => ({
    cardRepository: {},
}));
vi.mock("@/(shared)/repositories/card-event.repository", () => ({
    cardEventRepository: {},
}));
vi.mock("@/(shared)/repositories/discovery.repository", () => ({
    discoveryRepository: {},
}));
vi.mock("@/(shared)/lib/backlog-audit/backlog-audit-pull-request", () => ({
    openAuditPullRequest: (...args: unknown[]) => openPullRequestMock(...args),
}));
vi.mock("@/(shared)/lib/pull-request/pull-request-open", () => ({
    ensurePullRequest: vi.fn(),
}));
vi.mock("@/(shared)/lib/orchestrator/executor", () => ({
    getStageExecutor: () => null,
}));
vi.mock("@/(shared)/lib/orchestrator/executor-choice", () => ({
    executorsForRuns: () => Promise.resolve(new Map()),
    chooseExecutorFor: vi.fn(),
}));

const { completeBacklogAuditRun, endRun } = await import(
    "@/(shared)/lib/orchestrator/orchestrator"
);

const config = parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid).data;
if (config === undefined) {
    throw new Error("sample board.yml must parse");
}
const board = {
    id: "b1",
    config,
    repository: { owner: "o", name: "n" },
    stageSettings: {},
} as unknown as Parameters<typeof completeBacklogAuditRun>[0]["board"];
const NOW = new Date("2026-12-07T12:00:00.000Z");

const auditRun = runFixture({
    id: "r1",
    kind: "audit",
    auditId: "a1",
    cardId: "",
    slug: "",
    active: true,
    branch: "specs/backlog-audit-2026-12-07-a1",
});

const PULL_REQUEST = {
    number: 57,
    url: "https://github.com/o/r/pull/57",
    state: "open" as const,
    openedByBoard: true,
};

const complete = (outcome: "success" | "failed" | "needs_input" = "success") =>
    completeBacklogAuditRun({
        board,
        runId: "r1",
        outcome,
        endReason: "agent",
        summary: "## Relatório",
        now: NOW,
    });

beforeEach(() => {
    for (const mock of [findRunMock, finishMock, openPullRequestMock]) {
        mock.mockReset();
    }
    findRunMock.mockResolvedValue(auditRun);
    finishMock.mockResolvedValue({ ignored: false, auditId: "a1" });
});

describe("completeBacklogAuditRun", () => {
    it("opens the pull request of the run's branch before closing the run", async () => {
        const result = {
            status: "pr_open",
            pullRequest: PULL_REQUEST,
            pullRequestError: null,
        };
        openPullRequestMock.mockResolvedValue(result);

        expect(await complete()).toEqual({ ignored: false });

        expect(openPullRequestMock).toHaveBeenCalledWith(
            board,
            auditRun,
            "## Relatório",
            NOW
        );
        expect(finishMock).toHaveBeenCalledWith(
            expect.objectContaining({
                runId: "r1",
                summary: "## Relatório",
                result,
            })
        );
        expect(openPullRequestMock.mock.invocationCallOrder[0]).toBeLessThan(
            finishMock.mock.invocationCallOrder[0] as number
        );
    });

    it.each(["failed", "needs_input"] as const)(
        "fails the audit on %s without calling GitHub",
        async (outcome) => {
            await complete(outcome);

            expect(openPullRequestMock).not.toHaveBeenCalled();
            expect(finishMock).toHaveBeenCalledWith(
                expect.objectContaining({
                    result: {
                        status: "failed",
                        pullRequest: null,
                        pullRequestError: null,
                    },
                })
            );
        }
    );

    it("ignores a run that is no longer live, opening nothing", async () => {
        findRunMock.mockResolvedValue({ ...auditRun, active: false });

        expect(await complete()).toEqual({ ignored: true });
        expect(openPullRequestMock).not.toHaveBeenCalled();
        expect(finishMock).not.toHaveBeenCalled();
    });

    it("ignores a close the repository reports as already done", async () => {
        openPullRequestMock.mockResolvedValue({
            status: "finished",
            pullRequest: null,
            pullRequestError: null,
        });
        finishMock.mockResolvedValue({ ignored: true });

        expect(await complete()).toEqual({ ignored: true });
    });
});

describe("endRun for an audit", () => {
    it("fails the audit with the reason, without a report or a pull request", async () => {
        await endRun({
            board,
            run: { id: "r1", kind: "audit" },
            outcome: "failed",
            endReason: "timeout",
            now: NOW,
        });

        expect(openPullRequestMock).not.toHaveBeenCalled();
        expect(finishMock).toHaveBeenCalledWith(
            expect.objectContaining({
                summary: null,
                close: expect.objectContaining({ endReason: "timeout" }),
            })
        );
    });
});
