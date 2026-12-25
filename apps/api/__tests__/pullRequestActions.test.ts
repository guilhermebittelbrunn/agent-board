import {
    type CardPullRequest,
    parseBoardConfig,
    resolvePullRequestClosure,
} from "@repo/kanban-contract";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GithubPullRequest } from "@/(shared)/lib/github/github-client";
import { GithubApiError } from "@/(shared)/lib/github/github-errors";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";
import { pullRequestDocument } from "@/(shared)/mappers/card.mapper";
import {
    createFakeCardRepository,
    type FakeCardRepository,
} from "./fakeCardRepository";

const { cardStore, clientRef, appendMock, triggerMock, chooseMock, github } =
    vi.hoisted(() => ({
        cardStore: { current: null as FakeCardRepository | null },
        clientRef: { current: null as unknown },
        appendMock: vi.fn(),
        triggerMock: vi.fn(),
        chooseMock: vi.fn(),
        github: {
            getPullRequest: vi.fn(),
            findLatestPullRequest: vi.fn(),
            compareBehindBy: vi.fn(),
            listCheckSuites: vi.fn(),
            listCommitStatuses: vi.fn().mockResolvedValue([]),
            listCheckRuns: vi.fn().mockResolvedValue([]),
            markReadyForReview: vi.fn(),
            updatePullRequestBranch: vi.fn(),
            mergePullRequest: vi.fn(),
        },
    }));

vi.mock("@/(shared)/lib/orchestrator/release", () => ({
    processReleaseQueue: vi.fn(() => Promise.resolve()),
}));
vi.mock("@/(shared)/lib/board-notifications", () => ({
    notifyStageResult: vi.fn(),
    notifyDiscoveryFinished: vi.fn(),
    notifyCycleFinished: vi.fn(),
    notifyPullRequest: vi.fn(),
}));

vi.mock("@/(shared)/lib/github/github-client", () => ({
    getGithubClient: () => clientRef.current,
}));

vi.mock("@/(shared)/repositories/board.repository", () => ({
    boardRepository: {},
}));

vi.mock("@/(shared)/repositories/board-member.repository", () => ({
    boardMemberRepository: {},
}));

vi.mock("@/(shared)/repositories/card.repository", () => ({
    cardRepository: new Proxy(
        {},
        {
            get: (_target, property: string) =>
                (
                    cardStore.current?.repository as unknown as Record<
                        string,
                        unknown
                    >
                )[property],
        }
    ),
}));

vi.mock("@/(shared)/repositories/card-event.repository", () => ({
    cardEventRepository: {
        appendAgentEvent: (...args: unknown[]) => appendMock(...args),
    },
}));

vi.mock("@/(shared)/lib/orchestrator/executor-choice", () => ({
    chooseExecutorFor: (...args: unknown[]) => chooseMock(...args),
}));

vi.mock("@/(shared)/lib/orchestrator/orchestrator", () => ({
    triggerStage: (...args: unknown[]) => triggerMock(...args),
    settlePullRequest: async (_board: unknown, cardId: string) => {
        const store = cardStore.current as FakeCardRepository;
        const card = await store.repository.findById(cardId);
        const closure =
            card === null ? null : resolvePullRequestClosure(card, "pr");
        if (closure !== null && closure.lane !== "discarded") {
            await store.repository.move(cardId, {
                lane: closure.lane,
                movedByUserId: null,
            });
        }
    },
}));

const { runPullRequestAction } = await import(
    "@/(shared)/lib/pull-request/pull-request-actions"
);

const parsed = parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid);
if (!parsed.success) {
    throw new Error("sample config is invalid");
}
const config = parsed.data;
const BOARD_ID = "agent-board-demo--sample-app";
const board = {
    id: BOARD_ID,
    config,
    stageSettings: {},
    ownerUserId: "p-owner",
    ownerGithubId: "1",
    repository: {
        installationId: 1,
        owner: "agent-board-demo",
        name: "sample-app",
        fullName: "agent-board-demo/sample-app",
        defaultBranch: "main",
        private: false,
    },
} as unknown as Parameters<typeof runPullRequestAction>[0]["board"];
const AT = "2026-11-30T10:00:00.000Z";
const OCTO = { userId: "p-owner", login: "octo" };
const SHA_LENGTH = 40;
const PR_NUMBER = 12;
const SHA = "a".repeat(SHA_LENGTH);
const SLUG = "search-cards";
const SUITES = [
    { app: "fake-ci", name: "CI", conclusion: "success", headSha: SHA, at: AT },
];

const remote = (extra: Partial<GithubPullRequest> = {}): GithubPullRequest => ({
    number: 12,
    url: "https://github.com/agent-board-demo/sample-app/pull/12",
    title: "Busca",
    draft: false,
    headRef: "feat/search-cards",
    baseRef: "main",
    headSha: SHA,
    commits: 3,
    nodeId: "PR_node",
    state: "open",
    closedAt: null,
    closedByLogin: null,
    mergeable: true,
    mergeableState: "clean",
    mergeCommitSha: null,
    ...extra,
});

const stored = (extra: Partial<CardPullRequest> = {}): CardPullRequest => ({
    number: 12,
    url: "https://github.com/agent-board-demo/sample-app/pull/12",
    title: "Busca",
    draft: false,
    state: "open",
    headRef: "feat/search-cards",
    baseRef: "main",
    headSha: SHA,
    commits: 3,
    openedAt: AT,
    openedByBoard: true,
    dispatchAs: OCTO,
    closedAt: null,
    closedByLogin: null,
    nodeId: "PR_node",
    mergeability: "clean",
    behindBy: 0,
    checks: SUITES,
    reviews: [],
    commentRunsAt: [],
    unhandledCommentAt: null,
    ...extra,
});

let cards: FakeCardRepository;

const seed = (
    pullRequest: CardPullRequest | null = stored(),
    extra: Record<string, unknown> = {}
) =>
    cards.seed(BOARD_ID, SLUG, {
        lane: "stage",
        stageKey: "pr",
        state: "idle",
        pullRequest:
            pullRequest === null ? null : pullRequestDocument(pullRequest),
        ...extra,
    });

const withoutRequiredChecks = {
    ...board,
    config: {
        ...config,
        stages: config.stages.map((stage) =>
            stage.pullRequest
                ? {
                      ...stage,
                      pullRequest: {
                          ...stage.pullRequest,
                          requireChecks: false,
                      },
                  }
                : stage
        ),
    },
} as typeof board;

const act = (
    action: Parameters<typeof runPullRequestAction>[0]["action"],
    expectedHeadSha = SHA,
    actOn = board
) =>
    runPullRequestAction({
        action,
        board: actOn,
        slug: SLUG,
        expectedHeadSha,
        by: OCTO,
    });

const timeline = () =>
    appendMock.mock.calls.map((call) => String(call[1].markdown));

beforeEach(() => {
    cards = createFakeCardRepository();
    cardStore.current = cards;
    clientRef.current = github;
    for (const mock of [
        appendMock,
        triggerMock,
        chooseMock,
        ...Object.values(github),
    ]) {
        mock.mockReset();
    }
    github.getPullRequest.mockResolvedValue(remote());
    github.compareBehindBy.mockResolvedValue(0);
    github.listCheckSuites.mockResolvedValue(SUITES);
    github.listCommitStatuses.mockResolvedValue([]);
    github.listCheckRuns.mockResolvedValue([]);
    github.markReadyForReview.mockResolvedValue(undefined);
    github.updatePullRequestBranch.mockResolvedValue(undefined);
    github.mergePullRequest.mockResolvedValue({ sha: "merge-sha" });
    chooseMock.mockResolvedValue({ ok: true });
});

describe("common refusals", () => {
    it("refuses a card that is not on the pull request stage", async () => {
        cards.seed(BOARD_ID, SLUG, { lane: "tasks" });

        expect(await act("merge")).toMatchObject({
            ok: false,
            code: "CARD_NOT_IN_PULL_REQUEST_STAGE",
        });
    });

    it("refuses a card without an open pull request", async () => {
        seed(null);

        expect(await act("merge")).toMatchObject({
            ok: false,
            code: "PULL_REQUEST_NOT_OPEN",
        });
    });

    it("refuses when the head moved since the person looked", async () => {
        seed();
        github.getPullRequest.mockResolvedValue(
            remote({ headSha: "b".repeat(SHA_LENGTH) })
        );

        expect(await act("merge")).toMatchObject({
            ok: false,
            code: "PULL_REQUEST_HEAD_CHANGED",
        });
        expect(github.mergePullRequest).not.toHaveBeenCalled();
    });

    it.each(["ready", "update_branch", "merge", "resolve_conflicts"] as const)(
        "refuses %s with a live run",
        async (action) => {
            seed(stored(), { activeRunId: "r1" });

            expect(await act(action)).toMatchObject({
                ok: false,
                code: "CARD_RUN_ACTIVE",
            });
        }
    );

    it("refuses when the pull request was already merged on GitHub", async () => {
        const id = seed();
        github.getPullRequest.mockResolvedValue(
            remote({ state: "merged", closedAt: AT, closedByLogin: "octocat" })
        );

        expect(await act("merge")).toMatchObject({
            ok: false,
            code: "PULL_REQUEST_NOT_OPEN",
        });
        expect((await cards.repository.findById(id))?.lane).toBe("done");
    });
});

describe("ready", () => {
    it("marks a draft ready and says who did it", async () => {
        const id = seed(stored({ draft: true }));
        github.getPullRequest.mockResolvedValue(remote({ draft: true }));

        const result = await act("ready");

        expect(github.markReadyForReview).toHaveBeenCalledWith(
            expect.anything(),
            "PR_node"
        );
        expect(result.ok && result.card.pullRequest?.draft).toBe(false);
        expect((await cards.repository.findById(id))?.pullRequest?.draft).toBe(
            false
        );
        expect(timeline()).toEqual([
            "@octo marcou a PR #12 como pronta para review.",
        ]);
    });

    it("answers a pull request that is already ready without calling GitHub", async () => {
        seed();

        const result = await act("ready");

        expect(result.ok).toBe(true);
        expect(github.markReadyForReview).not.toHaveBeenCalled();
        expect(timeline()).toEqual([]);
    });

    it("maps a permission refusal to GITHUB_APP_PERMISSION_MISSING", async () => {
        seed(stored({ draft: true }));
        github.getPullRequest.mockResolvedValue(remote({ draft: true }));
        github.markReadyForReview.mockRejectedValue(
            new GithubApiError("permission_denied")
        );

        expect(await act("ready")).toMatchObject({
            ok: false,
            code: "GITHUB_APP_PERMISSION_MISSING",
            status: 503,
        });
    });

    it("maps any other GraphQL error to GITHUB_PULL_REQUEST_REJECTED", async () => {
        seed(stored({ draft: true }));
        github.getPullRequest.mockResolvedValue(remote({ draft: true }));
        github.markReadyForReview.mockRejectedValue(
            new GithubApiError("unprocessable")
        );

        expect(await act("ready")).toMatchObject({
            ok: false,
            code: "GITHUB_PULL_REQUEST_REJECTED",
            status: 422,
        });
    });
});

describe("update_branch", () => {
    beforeEach(() => {
        github.compareBehindBy.mockResolvedValue(2);
    });

    it("updates with the expected head and resets the mergeability", async () => {
        const id = seed();

        const result = await act("update_branch");

        expect(github.updatePullRequestBranch).toHaveBeenCalledWith(
            expect.anything(),
            PR_NUMBER,
            SHA
        );
        expect(result.ok).toBe(true);
        expect(
            (await cards.repository.findById(id))?.pullRequest
        ).toMatchObject({
            mergeability: "unknown",
            behindBy: null,
        });
        expect(timeline()).toEqual(["@octo atualizou a PR #12 com main."]);
    });

    it("refuses a pull request up to date with the base", async () => {
        seed();
        github.compareBehindBy.mockResolvedValue(0);

        expect(await act("update_branch")).toMatchObject({
            ok: false,
            code: "PULL_REQUEST_NOT_BEHIND",
        });
    });

    it("refuses a pull request in conflict", async () => {
        seed();
        github.getPullRequest.mockResolvedValue(
            remote({ mergeable: false, mergeableState: "dirty" })
        );

        expect(await act("update_branch")).toMatchObject({
            ok: false,
            code: "PULL_REQUEST_NOT_MERGEABLE",
        });
    });

    it("turns the 422 of GitHub into PULL_REQUEST_UPDATE_REJECTED and syncs the state", async () => {
        seed();
        github.updatePullRequestBranch.mockRejectedValue(
            new GithubApiError("unprocessable")
        );

        expect(await act("update_branch")).toMatchObject({
            ok: false,
            code: "PULL_REQUEST_UPDATE_REJECTED",
            status: 409,
        });
        expect(github.getPullRequest.mock.calls.length).toBeGreaterThan(1);
    });
});

describe("merge", () => {
    it("merges with the sha and the method of the stage, and sends the card to Done", async () => {
        const id = seed();

        const result = await act("merge");

        expect(github.mergePullRequest).toHaveBeenCalledWith(
            expect.anything(),
            PR_NUMBER,
            {
                sha: SHA,
                method: "merge",
            }
        );
        expect(result.ok && result.card.lane).toBe("done");
        const card = await cards.repository.findById(id);
        expect(card?.pullRequest).toMatchObject({
            state: "merged",
            closedByLogin: "octo",
            mergeCommitSha: "merge-sha",
        });
        expect(timeline()).toEqual([
            "PR #12 mergeada por @octo pelo board (merge).",
        ]);
    });

    it("does not write the merge to the timeline again when the webhook recorded it first", async () => {
        const id = seed();
        github.mergePullRequest.mockImplementation(async () => {
            await cards.repository.updatePullRequest(id, (current) => ({
                pullRequest: {
                    ...current.pullRequest,
                    state: "merged",
                    closedAt: AT,
                    closedByLogin: "app[bot]",
                } as CardPullRequest,
            }));
            return { sha: null };
        });

        const result = await act("merge");

        expect(result.ok).toBe(true);
        expect(timeline()).toEqual([]);
    });

    it("refuses a draft", async () => {
        seed(stored({ draft: true }));
        github.getPullRequest.mockResolvedValue(remote({ draft: true }));

        expect(await act("merge")).toMatchObject({
            ok: false,
            code: "PULL_REQUEST_NOT_MERGEABLE",
        });
    });

    it("refuses a pull request without checks by default", async () => {
        seed();
        github.listCheckSuites.mockResolvedValue([]);

        expect(await act("merge")).toMatchObject({
            ok: false,
            code: "PULL_REQUEST_CHECKS_NOT_PASSING",
        });
        expect(github.mergePullRequest).not.toHaveBeenCalled();
    });

    it("merges a pull request without checks when the stage does not require them", async () => {
        seed();
        github.listCheckSuites.mockResolvedValue([]);

        const result = await act("merge", SHA, withoutRequiredChecks);

        expect(result.ok).toBe(true);
        expect(github.mergePullRequest).toHaveBeenCalledWith(
            expect.anything(),
            PR_NUMBER,
            { sha: SHA, method: "merge" }
        );
    });

    it("still refuses a running check when the stage does not require checks", async () => {
        seed();
        github.listCheckSuites.mockResolvedValue([
            { ...SUITES[0], conclusion: "in_progress" },
        ]);

        expect(await act("merge", SHA, withoutRequiredChecks)).toMatchObject({
            ok: false,
            code: "PULL_REQUEST_CHECKS_NOT_PASSING",
        });
        expect(github.mergePullRequest).not.toHaveBeenCalled();
    });

    it("refuses with failing checks", async () => {
        seed();
        github.listCheckSuites.mockResolvedValue([
            { ...SUITES[0], conclusion: "failure" },
        ]);

        expect(await act("merge")).toMatchObject({
            ok: false,
            code: "PULL_REQUEST_CHECKS_NOT_PASSING",
        });
        expect(github.mergePullRequest).not.toHaveBeenCalled();
    });

    it("refuses while GitHub still computes the mergeability", async () => {
        seed();
        github.getPullRequest.mockResolvedValue(
            remote({ mergeable: null, mergeableState: "unknown" })
        );

        expect(await act("merge")).toMatchObject({
            ok: false,
            code: "PULL_REQUEST_NOT_MERGEABLE",
        });
    });

    it.each([
        ["not_mergeable", "PULL_REQUEST_NOT_MERGEABLE"],
        ["head_changed", "PULL_REQUEST_HEAD_CHANGED"],
        ["unprocessable", "PULL_REQUEST_NOT_MERGEABLE"],
        ["permission_denied", "GITHUB_APP_PERMISSION_MISSING"],
        ["rate_limited", "GITHUB_RATE_LIMITED"],
    ] as const)("maps %s from GitHub to %s", async (kind, code) => {
        seed();
        github.mergePullRequest.mockRejectedValue(new GithubApiError(kind));

        expect(await act("merge")).toMatchObject({ ok: false, code });
    });
});

describe("resolve_conflicts", () => {
    const conflicted = () =>
        github.getPullRequest.mockResolvedValue(
            remote({ mergeable: false, mergeableState: "dirty" })
        );

    it("starts a pr_conflict run as the person and says so", async () => {
        const id = seed();
        conflicted();
        triggerMock.mockImplementation(async () => ({
            ok: true,
            card: await cards.repository.findById(id),
            run: { id: "r2" },
        }));

        const result = await act("resolve_conflicts");

        expect(result.ok).toBe(true);
        expect(triggerMock).toHaveBeenCalledWith(
            expect.objectContaining({
                slug: SLUG,
                stageKey: "pr",
                by: OCTO,
                trigger: "pr_conflict",
            })
        );
        expect(timeline()).toEqual([
            "Resolução de conflitos da PR #12 disparada por @octo (/resolve-conflicts).",
        ]);
    });

    it("refuses without conflict", async () => {
        seed();

        expect(await act("resolve_conflicts")).toMatchObject({
            ok: false,
            code: "PULL_REQUEST_NOT_IN_CONFLICT",
        });
        expect(triggerMock).not.toHaveBeenCalled();
    });

    it("refuses when the stage declares no conflict command", async () => {
        seed();
        conflicted();
        const noCommand = {
            ...board,
            config: {
                ...config,
                stages: config.stages.map((stage) =>
                    stage.pullRequest === undefined
                        ? stage
                        : { ...stage, onConflict: undefined }
                ),
            },
        } as typeof board;

        expect(
            await runPullRequestAction({
                action: "resolve_conflicts",
                board: noCommand,
                slug: SLUG,
                expectedHeadSha: SHA,
                by: OCTO,
            })
        ).toMatchObject({
            ok: false,
            code: "PULL_REQUEST_CONFLICT_COMMAND_MISSING",
        });
    });

    it("answers without an executor", async () => {
        seed();
        conflicted();
        chooseMock.mockResolvedValue({ ok: false, refusal: "none_available" });

        expect(await act("resolve_conflicts")).toMatchObject({
            ok: false,
            code: "RUN_EXECUTOR_UNAVAILABLE",
        });
    });
});

describe("without the GitHub App", () => {
    it("answers GITHUB_APP_NOT_CONFIGURED", async () => {
        clientRef.current = null;
        seed();

        expect(await act("merge")).toMatchObject({
            ok: false,
            code: "GITHUB_APP_NOT_CONFIGURED",
            status: 503,
        });
    });
});
