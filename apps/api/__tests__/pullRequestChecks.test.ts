import {
    type CardPullRequest,
    type PullRequestCheck,
    parseBoardConfig,
} from "@repo/kanban-contract";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GithubApiError } from "@/(shared)/lib/github/github-errors";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";

const {
    stored,
    chooseMock,
    triggerMock,
    appendMock,
    listSuitesMock,
    listStatusesMock,
} = vi.hoisted(() => ({
    stored: { card: null as unknown, retryWith: null as unknown },
    chooseMock: vi.fn(),
    triggerMock: vi.fn(),
    appendMock: vi.fn(),
    listSuitesMock: vi.fn(),
    listStatusesMock: vi.fn().mockResolvedValue([]),
}));

vi.mock("@/(shared)/lib/github/github-client", () => ({
    getGithubClient: () => ({
        listCheckSuites: (...args: unknown[]) => listSuitesMock(...args),
        listCommitStatuses: (...args: unknown[]) => listStatusesMock(...args),
        listCheckRuns: () => Promise.resolve([]),
    }),
}));
vi.mock("@/(shared)/lib/orchestrator/executor-choice", () => ({
    chooseExecutorFor: (...args: unknown[]) => chooseMock(...args),
}));
vi.mock("@/(shared)/lib/orchestrator/orchestrator", () => ({
    triggerStage: (...args: unknown[]) => triggerMock(...args),
}));
vi.mock("@/(shared)/lib/pull-request/pull-request-events", () => ({
    appendBoardUpdate: (...args: unknown[]) => appendMock(...args),
    pullRequestEventText: {
        checksAuto: (
            number: number,
            checks: string,
            run: { command: string; attempt: number; max: number }
        ) =>
            `auto ${number}|${checks}|${run.command}|${run.attempt}|${run.max}`,
        checksLimit: (...args: unknown[]) => `limit ${args.join("|")}`,
    },
}));
vi.mock("@/(shared)/repositories/card.repository", () => ({
    cardRepository: {
        updatePullRequest: (
            _id: string,
            update: (current: CardRecord) => {
                pullRequest?: CardPullRequest;
                state?: string;
            } | null
        ) => {
            let current = stored.card as CardRecord;
            if (stored.retryWith !== null) {
                update(current);
                current = stored.retryWith as CardRecord;
                stored.card = current;
            }
            const patch = update(current);
            if (patch !== null) {
                stored.card = {
                    ...current,
                    ...(patch.pullRequest === undefined
                        ? {}
                        : { pullRequest: patch.pullRequest }),
                    ...(patch.state === undefined
                        ? {}
                        : { state: patch.state }),
                };
            }
            return Promise.resolve(stored.card);
        },
    },
}));

const { fixChecksAutomatically } = await import(
    "@/(shared)/lib/pull-request/pull-request-checks"
);

const parsed = parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid);
if (!parsed.success) {
    throw new Error("sample board config should parse");
}
const config = parsed.data;
const NOW = new Date("2026-11-30T10:00:00.000Z");
const OCTO = { userId: "u1", login: "octo" };

const board = {
    id: "b1",
    config,
    repository: {
        installationId: 1,
        owner: "agent-board-demo",
        name: "sample-app",
        fullName: "agent-board-demo/sample-app",
        defaultBranch: "main",
        private: false,
    },
    stageSettings: {},
};

const suite = (
    conclusion: string,
    app = "github-actions",
    headSha = "sha1"
): PullRequestCheck => ({
    app,
    name: app,
    conclusion,
    headSha,
    at: NOW.toISOString(),
});

const pullRequest = (
    overrides: Partial<CardPullRequest> = {}
): CardPullRequest => ({
    number: 12,
    url: "https://github.com/agent-board-demo/sample-app/pull/12",
    title: "Busca",
    draft: false,
    state: "open",
    headRef: "feat/search-cards",
    baseRef: "main",
    headSha: "sha1",
    commits: 3,
    openedAt: "2026-11-30T09:00:00.000Z",
    openedByBoard: true,
    dispatchAs: OCTO,
    closedAt: null,
    closedByLogin: null,
    nodeId: null,
    mergeability: "clean",
    behindBy: null,
    checks: [suite("failure")],
    reviews: [],
    commentRunsAt: [],
    unhandledCommentAt: null,
    ...overrides,
});

const card = (overrides: Partial<CardRecord> = {}): CardRecord =>
    ({
        id: "b1__search-cards",
        boardId: "b1",
        slug: "search-cards",
        lane: "stage",
        stageKey: "pr",
        state: "idle",
        activeRunId: null,
        cycleId: null,
        pullRequest: pullRequest(),
        ...overrides,
    }) as CardRecord;

const stage = config.stages.find((item) => item.key === "pr");

beforeEach(() => {
    for (const mock of [
        chooseMock,
        triggerMock,
        appendMock,
        listSuitesMock,
        listStatusesMock,
    ]) {
        mock.mockReset();
    }
    stored.retryWith = null;
    chooseMock.mockResolvedValue({ ok: true, executor: "local" });
    listSuitesMock.mockResolvedValue([suite("failure")]);
    listStatusesMock.mockResolvedValue([]);
    triggerMock.mockImplementation(() =>
        Promise.resolve({ ok: true, card: stored.card, run: { id: "r1" } })
    );
});

async function fix(current: CardRecord, target = board) {
    stored.card = current;
    return await fixChecksAutomatically(target, current, NOW);
}

const pullRequestOf = () => (stored.card as CardRecord).pullRequest;

describe("fixChecksAutomatically", () => {
    it("has the checks command on the sample stage", () => {
        expect(stage?.onChecksFailed).toBe("/fix-checks");
    });

    it("runs the checks command as the person who opened the pull request and marks the head", async () => {
        expect(await fix(card())).toBe(true);

        expect(triggerMock).toHaveBeenCalledWith(
            expect.objectContaining({
                slug: "search-cards",
                stageKey: "pr",
                by: OCTO,
                trigger: "pr_checks",
            })
        );
        expect(pullRequestOf()).toMatchObject({
            checksAttemptSha: "sha1",
            checksAttempts: 1,
            checksRunsAt: [NOW.toISOString()],
        });
        expect(appendMock).toHaveBeenCalledTimes(1);
        expect(appendMock.mock.calls[0][1]).toBe(
            "auto 12|github-actions|/fix-checks|1|2"
        );
    });

    it("stores the suites it just read so the agent and the screen see the whole head", async () => {
        listSuitesMock.mockResolvedValue([
            suite("failure"),
            suite("success", "lint"),
        ]);

        await fix(card());

        expect(pullRequestOf()?.checks.map((check) => check.app)).toEqual([
            "github-actions",
            "lint",
        ]);
    });

    it("runs once per head: the second call sees the head marked", async () => {
        const current = card();
        await fix(current);
        triggerMock.mockClear();

        expect(
            await fixChecksAutomatically(board, stored.card as CardRecord, NOW)
        ).toBe(false);
        expect(triggerMock).not.toHaveBeenCalled();
    });

    it("does not run when a concurrent claim marked the head after the first read", async () => {
        const current = card();
        stored.card = {
            ...current,
            pullRequest: pullRequest({ checksAttemptSha: "sha1" }),
        };

        expect(await fixChecksAutomatically(board, current, NOW)).toBe(false);
        expect(triggerMock).not.toHaveBeenCalled();
        expect(appendMock).not.toHaveBeenCalled();
    });

    it("marks nothing when no runner can take it", async () => {
        chooseMock.mockResolvedValue({ ok: false });

        expect(await fix(card())).toBe(false);
        expect(pullRequestOf()?.checksAttemptSha ?? null).toBeNull();
        expect(triggerMock).not.toHaveBeenCalled();
    });

    it("waits while a suite is still running", async () => {
        listSuitesMock.mockResolvedValue([
            suite("failure"),
            suite("in_progress", "lint"),
        ]);

        expect(await fix(card())).toBe(false);
        expect(triggerMock).not.toHaveBeenCalled();
        expect(pullRequestOf()?.checksAttemptSha ?? null).toBeNull();
    });

    it("does not call GitHub when the stored checks do not call for a run", async () => {
        const quiet = card({
            pullRequest: pullRequest({ checks: [suite("success")] }),
        });

        expect(await fix(quiet)).toBe(false);
        expect(listSuitesMock).not.toHaveBeenCalled();
    });

    it("returns false without throwing when GitHub fails", async () => {
        listSuitesMock.mockRejectedValue(new GithubApiError("unavailable"));

        expect(await fix(card())).toBe(false);
        expect(triggerMock).not.toHaveBeenCalled();
    });

    it("leaves a card with a live run, inside a cycle, or in conflict alone", async () => {
        expect(await fix(card({ activeRunId: "r0" }))).toBe(false);
        expect(await fix(card({ cycleId: "c1" }))).toBe(false);
        expect(
            await fix(
                card({ pullRequest: pullRequest({ mergeability: "conflict" }) })
            )
        ).toBe(false);
        expect(triggerMock).not.toHaveBeenCalled();
    });

    it("does nothing without the command or with the limit at 0", async () => {
        const withoutCommand = {
            ...board,
            config: {
                ...config,
                stages: config.stages.map((item) =>
                    item.key === "pr"
                        ? { ...item, onChecksFailed: undefined }
                        : item
                ),
            },
        };
        const off = {
            ...board,
            config: {
                ...config,
                limits: { ...config.limits, maxCheckFixRunsPerPr: 0 },
            },
        };

        expect(await fix(card(), withoutCommand)).toBe(false);
        expect(await fix(card(), off)).toBe(false);
        expect(listSuitesMock).not.toHaveBeenCalled();
        expect(triggerMock).not.toHaveBeenCalled();
    });

    it("records a refused run in the log and does not announce it", async () => {
        triggerMock.mockResolvedValue({ ok: false, code: "CARD_RUN_ACTIVE" });

        expect(await fix(card())).toBe(false);
        expect(appendMock).not.toHaveBeenCalled();
    });

    it("escalates at the limit: the card waits for a person and the timeline says so once", async () => {
        const exhausted = card({
            pullRequest: pullRequest({ checksAttempts: 2 }),
        });

        expect(await fix(exhausted)).toBe(true);

        expect(triggerMock).not.toHaveBeenCalled();
        expect((stored.card as CardRecord).state).toBe("waiting_input");
        expect(pullRequestOf()?.checksEscalatedSha).toBe("sha1");
        expect(appendMock).toHaveBeenCalledTimes(1);
        expect(appendMock.mock.calls[0][1]).toBe("limit 12|github-actions|2");

        expect(
            await fixChecksAutomatically(board, stored.card as CardRecord, NOW)
        ).toBe(false);
        expect(appendMock).toHaveBeenCalledTimes(1);
    });

    it("does not start a run when the transaction retries and the head is already claimed", async () => {
        const current = card();
        stored.retryWith = {
            ...current,
            pullRequest: pullRequest({ checksAttemptSha: "sha1" }),
        };

        expect(await fix(current)).toBe(false);
        expect(triggerMock).not.toHaveBeenCalled();
        expect(appendMock).not.toHaveBeenCalled();
    });

    it("does not announce the limit twice when the transaction retries and the head is already escalated", async () => {
        const current = card({
            pullRequest: pullRequest({ checksAttempts: 2 }),
        });
        stored.retryWith = {
            ...current,
            pullRequest: pullRequest({
                checksAttempts: 2,
                checksEscalatedSha: "sha1",
            }),
        };

        expect(await fix(current)).toBe(false);
        expect(appendMock).not.toHaveBeenCalled();
    });

    it("does not read GitHub at the limit when the card is not idle", async () => {
        const failed = card({
            state: "failed",
            pullRequest: pullRequest({ checksAttempts: 2 }),
        });

        expect(await fix(failed)).toBe(false);
        expect(listSuitesMock).not.toHaveBeenCalled();
        expect(appendMock).not.toHaveBeenCalled();
    });

    it("does not run again for a head that was escalated", async () => {
        const escalated = card({
            state: "waiting_input",
            pullRequest: pullRequest({
                checksAttempts: 2,
                checksEscalatedSha: "sha1",
            }),
        });

        expect(await fix(escalated)).toBe(false);
        expect(triggerMock).not.toHaveBeenCalled();
    });
});
