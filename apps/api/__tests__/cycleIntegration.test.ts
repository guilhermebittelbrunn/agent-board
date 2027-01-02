import { parseBoardConfig } from "@repo/kanban-contract";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";

const github = {
    getPullRequest: vi.fn(),
    getBranchHead: vi.fn(),
    mergePullRequest: vi.fn(),
};
const cycles = { findInBoard: vi.fn(), closeBranch: vi.fn() };
const cards = { findById: vi.fn(), listByBoard: vi.fn() };
const runs = { settleCycleRun: vi.fn() };
const advance = vi.fn();
const trigger = vi.fn();
const end = vi.fn();
const closed = vi.fn();
const openPullRequest = vi.fn();

vi.mock("@/(shared)/lib/github/github-client", () => ({
    getGithubClient: () => github,
}));
vi.mock("@/(shared)/repositories/cycle.repository", () => ({
    cycleRepository: cycles,
}));
vi.mock("@/(shared)/repositories/card.repository", () => ({
    cardRepository: cards,
}));
vi.mock("@/(shared)/repositories/run.repository", () => ({
    runRepository: runs,
}));
vi.mock("@/(shared)/lib/orchestrator/cycle", () => ({
    advanceOnIntegration: advance,
    onCycleBranchClosed: closed,
}));
vi.mock("@/(shared)/lib/pull-request/pull-request-open", () => ({
    openCyclePullRequest: openPullRequest,
    fitPullRequestBody: (body: string, footer: string) => body + footer,
    boardUrlOf: () => null,
    cardUrlOf: () => null,
}));
vi.mock("@/(shared)/lib/orchestrator/cycle-work", () => ({
    close: () => ({}),
    endCycleRun: end,
}));
vi.mock("@/(shared)/lib/orchestrator/orchestrator", () => ({
    triggerStage: trigger,
}));

const { onCycleWorkResult } = await import(
    "@/(shared)/lib/orchestrator/cycle-integration"
);

const NOW = new Date("2027-01-02T05:00:00.000Z");
const SHA_LENGTH = 40;
const HEAD = "a".repeat(SHA_LENGTH);
const BASE = "b".repeat(SHA_LENGTH);
const MERGE = "c".repeat(SHA_LENGTH);
const parsed = parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid);
if (!parsed.data) {
    throw new Error("the sample board config does not parse");
}
const sample = parsed.data;
const PR_NUMBER = 7;
const config = {
    ...sample,
    stages: sample.stages.map((stage) =>
        stage.pullRequest
            ? {
                  ...stage,
                  pullRequest: {
                      ...stage.pullRequest,
                      onConflict: "/resolve-conflicts",
                  },
              }
            : stage
    ),
};
const board = {
    id: "board",
    config,
    repository: { installationId: 1, owner: "octo", name: "repo" },
} as never;
const integration = {
    step: "measuring",
    queuedAt: NOW.toISOString(),
    gateFailures: 0,
    conflictRuns: 0,
    headSha: null,
    cycleSha: null,
    error: null,
};
const run = {
    id: "run",
    cycleId: "cycle",
    cycleWork: {
        op: "integrate" as const,
        slug: "first",
        taskBranch: "feat/first",
        cycleBranch: "cycle/x",
    },
};
const ready = {
    status: "ready" as const,
    headSha: HEAD,
    baseSha: BASE,
    files: ["a.ts"],
    verification: null,
};
const apply = (result: Parameters<typeof onCycleWorkResult>[0]["result"]) =>
    onCycleWorkResult({ board, run, result, now: NOW });
const measured = () => runs.settleCycleRun.mock.calls[0]?.[0].measured;

beforeEach(() => {
    vi.resetAllMocks();
    cycles.findInBoard.mockResolvedValue({
        id: "cycle",
        branch: { name: "cycle/x", activeRunId: "run" },
        startedBy: { userId: "u", login: "octo" },
        executorPlan: [],
        items: [{ slug: "first", cardId: "card", integration }],
    });
    cards.findById.mockResolvedValue({
        id: "card",
        pullRequest: { number: PR_NUMBER },
        cycleWork: null,
    });
    github.getPullRequest.mockResolvedValue({
        state: "open",
        baseRef: "cycle/x",
        headSha: HEAD,
    });
    github.getBranchHead.mockResolvedValue({ sha: BASE });
    github.mergePullRequest.mockResolvedValue({ sha: MERGE });
    runs.settleCycleRun.mockResolvedValue({ ignored: false });
    trigger.mockResolvedValue({ ok: true });
});

describe("applying what the runner measured", () => {
    it("merges at the measured head and marks the task integrated", async () => {
        await apply(ready);

        expect(github.mergePullRequest).toHaveBeenCalledWith(
            expect.anything(),
            PR_NUMBER,
            { sha: HEAD, method: "merge" }
        );
        expect(measured()).toMatchObject({
            item: {
                status: "integrated",
                files: ["a.ts"],
                merges: [{ number: PR_NUMBER, sha: MERGE }],
            },
            card: { id: "card", cycleWork: { state: "integrated" } },
        });
        expect(advance).toHaveBeenCalledWith(board, "cycle", [], NOW);
    });

    it("measures again when the cycle branch moved", async () => {
        github.getBranchHead.mockResolvedValue({ sha: MERGE });

        await apply(ready);

        expect(github.mergePullRequest).not.toHaveBeenCalled();
        expect(measured()).toBeUndefined();
    });

    it("adopts a merge that already happened", async () => {
        github.getPullRequest.mockResolvedValue({
            state: "merged",
            baseRef: "cycle/x",
            mergeCommitSha: MERGE,
        });

        await apply(ready);

        expect(github.mergePullRequest).not.toHaveBeenCalled();
        expect(measured()).toMatchObject({ item: { status: "integrated" } });
    });

    it("sends a conflict to a session on the task", async () => {
        await apply({ status: "conflict", files: [] });

        expect(measured()).toMatchObject({
            item: { integration: { step: "fixing", conflictRuns: 1 } },
        });
        expect(trigger).toHaveBeenCalledWith(
            expect.objectContaining({
                slug: "first",
                trigger: "cycle_conflict",
                cycleId: "cycle",
            })
        );
    });

    it("takes the task out of the cycle when the runner could not work", async () => {
        await apply({ status: "error", message: "boom" });

        expect(advance).toHaveBeenCalledWith(
            board,
            "cycle",
            [
                {
                    slug: "first",
                    result: "failed",
                    code: "CYCLE_ITEM_PULL_REQUEST_FAILED",
                },
            ],
            NOW
        );
    });

    it("changes nothing for a run the cycle no longer waits for", async () => {
        cycles.findInBoard.mockResolvedValue({
            id: "cycle",
            branch: { name: "cycle/x", activeRunId: null },
            items: [{ slug: "first", cardId: "card", integration }],
        });

        await apply(ready);

        expect(github.mergePullRequest).not.toHaveBeenCalled();
        expect(end).toHaveBeenCalled();
    });
});

describe("the finished branch of a cycle", () => {
    const finish = (
        result: Parameters<typeof onCycleWorkResult>[0]["result"]
    ) =>
        onCycleWorkResult({
            board,
            run: {
                id: "run",
                cycleId: "cycle",
                cycleWork: {
                    op: "finish",
                    cycleBranch: "cycle/x",
                    base: "main",
                },
            },
            result,
            now: NOW,
        });

    beforeEach(() => {
        cycles.findInBoard.mockResolvedValue({
            id: "cycle",
            createdAt: NOW.toISOString(),
            branch: { name: "cycle/x", phase: "finishing", activeRunId: "run" },
            startedBy: { userId: "u", login: "octo" },
            items: [
                { slug: "first", title: "First", status: "integrated" },
                { slug: "second", title: "Second", status: "failed" },
            ],
        });
        cards.listByBoard.mockResolvedValue([]);
        cycles.closeBranch.mockResolvedValue({ id: "cycle" });
    });

    it("opens one pull request for what was integrated", async () => {
        openPullRequest.mockResolvedValue({ number: PR_NUMBER });

        await finish(ready);

        expect(openPullRequest.mock.calls[0]?.[1]).toMatchObject({
            head: "cycle/x",
            title: "Ciclo de 2027-01-02: 1 tarefa(s)",
        });
        expect(cycles.closeBranch).toHaveBeenCalledWith(
            expect.objectContaining({
                close: {
                    phase: "pull_request",
                    pullRequest: { number: PR_NUMBER },
                },
            })
        );
        expect(closed).toHaveBeenCalled();
    });

    it("leaves the branch ready with the reason when the checks fail", async () => {
        await finish({ status: "conflict", files: [] });

        expect(openPullRequest).not.toHaveBeenCalled();
        expect(cycles.closeBranch).toHaveBeenCalledWith(
            expect.objectContaining({
                close: { phase: "ready", code: "CYCLE_FINISH_FAILED" },
            })
        );
    });
});
