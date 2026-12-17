import { parseBoardConfig } from "@repo/kanban-contract";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";
import { FAKE_RUN_DURATION_MS } from "@/(shared)/lib/orchestrator/fake-executor";
import type { RunRecord } from "@/(shared)/mappers/run.mapper";
import { isoBefore, NOW, runFixture } from "./runnerFixtures";

const ONE_SECOND_MS = 1000;

const { store, findRunMock, finishMock, openPullRequestMock, fakeExecutor } =
    vi.hoisted(() => ({
        store: { runs: [] as RunRecord[] },
        findRunMock: vi.fn(),
        finishMock: vi.fn(),
        openPullRequestMock: vi.fn(),
        fakeExecutor: {
            kind: "fake",
            dispatch: vi.fn(),
            cancel: vi.fn(),
            collect: vi.fn(),
        },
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
        listActiveByBoard: () =>
            Promise.resolve(store.runs.filter((run) => run.active)),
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
    getStageExecutor: (kind: string) => (kind === "fake" ? fakeExecutor : null),
}));
vi.mock("@/(shared)/lib/orchestrator/executor-choice", () => ({
    executorsForRuns: () => Promise.resolve(new Map()),
    chooseExecutorFor: vi.fn(),
    ownersWaitingForSlot: () => Promise.resolve(new Set()),
}));

const { tick } = await import("@/(shared)/lib/orchestrator/orchestrator");
const { FAKE_AUDIT_REPORT } = await import(
    "@/(shared)/lib/orchestrator/fake-discovery"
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
} as unknown as Parameters<typeof tick>[0];

const auditRun = (overrides: Partial<RunRecord> = {}): RunRecord =>
    runFixture({
        id: "ar1",
        kind: "audit",
        auditId: "a1",
        cardId: "",
        slug: "",
        executor: "fake",
        status: "running",
        active: true,
        boardId: "b1",
        branch: "specs/backlog-audit-2026-12-07-a1",
        startedAt: isoBefore(FAKE_RUN_DURATION_MS + ONE_SECOND_MS),
        ...overrides,
    });

beforeEach(() => {
    store.runs = [];
    for (const mock of [
        findRunMock,
        finishMock,
        openPullRequestMock,
        fakeExecutor.dispatch,
        fakeExecutor.collect,
    ]) {
        mock.mockReset();
    }
    fakeExecutor.collect.mockResolvedValue([]);
    finishMock.mockResolvedValue({ ignored: false, auditId: "a1" });
    openPullRequestMock.mockResolvedValue({
        status: "pr_open",
        pullRequest: { number: 57 },
        pullRequestError: null,
    });
});

describe("the test executor's audit", () => {
    it("waits for the usual delay before opening the pull request", async () => {
        store.runs = [auditRun({ startedAt: isoBefore(ONE_SECOND_MS) })];
        findRunMock.mockResolvedValue(store.runs[0]);

        await tick(board, NOW);

        expect(openPullRequestMock).not.toHaveBeenCalled();
        expect(finishMock).not.toHaveBeenCalled();
    });

    it("closes with the fixed report and opens the pull request after the delay", async () => {
        store.runs = [auditRun()];
        findRunMock.mockResolvedValue(store.runs[0]);

        await tick(board, NOW);

        expect(openPullRequestMock).toHaveBeenCalledWith(
            board,
            store.runs[0],
            FAKE_AUDIT_REPORT,
            NOW
        );
        expect(finishMock).toHaveBeenCalledWith(
            expect.objectContaining({
                runId: "ar1",
                summary: FAKE_AUDIT_REPORT,
            })
        );
    });

    it("leaves a queued audit run alone until it runs", async () => {
        store.runs = [auditRun({ status: "queued" })];

        await tick(board, NOW);

        expect(finishMock).not.toHaveBeenCalled();
    });

    it("keeps an audit run out of the card executor's collect", async () => {
        store.runs = [auditRun({ startedAt: isoBefore(1) })];

        await tick(board, NOW);

        expect(fakeExecutor.collect).not.toHaveBeenCalled();
    });
});
