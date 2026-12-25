import {
    type CardPullRequest,
    parseBoardConfig,
    resolvePullRequestClosure,
} from "@repo/kanban-contract";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { GithubPullRequest } from "@/(shared)/lib/github/github-client";
import { GithubApiError } from "@/(shared)/lib/github/github-errors";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";
import {
    deliveryRevertDocument,
    pullRequestDocument,
} from "@/(shared)/mappers/card.mapper";
import {
    createFakeCardRepository,
    type FakeCardRepository,
} from "./fakeCardRepository";

const {
    cardStore,
    clientRef,
    claimBoardMock,
    findOwnerMock,
    appendMock,
    github,
} = vi.hoisted(() => ({
    cardStore: { current: null as FakeCardRepository | null },
    clientRef: { current: null as unknown },
    claimBoardMock: vi.fn(),
    findOwnerMock: vi.fn(),
    appendMock: vi.fn(),
    github: {
        getPullRequest: vi.fn(),
        findLatestPullRequest: vi.fn(),
        compareBehindBy: vi.fn(),
        listCheckSuites: vi.fn(),
        listCommitStatuses: vi.fn().mockResolvedValue([]),
        listCheckRuns: vi.fn().mockResolvedValue([]),
    },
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
    boardRepository: {
        claimPullRequestCheck: (...args: unknown[]) => claimBoardMock(...args),
    },
}));

vi.mock("@/(shared)/repositories/board-member.repository", () => ({
    boardMemberRepository: {
        findActive: (...args: unknown[]) => findOwnerMock(...args),
    },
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

vi.mock("@/(shared)/lib/orchestrator/release", () => ({
    processReleaseQueue: vi.fn(() => Promise.resolve()),
}));

vi.mock("@/(shared)/lib/orchestrator/orchestrator", () => ({
    settlePullRequest: async (_board: unknown, cardId: string) => {
        const store = cardStore.current as FakeCardRepository;
        const card = await store.repository.findById(cardId);
        if (card === null) {
            return;
        }
        const closure = resolvePullRequestClosure(card, "pr");
        if (closure !== null && closure.lane !== "discarded") {
            await store.repository.move(cardId, {
                lane: closure.lane,
                movedByUserId: null,
            });
        }
    },
}));

const { reconcilePullRequests, syncCardPullRequest } = await import(
    "@/(shared)/lib/pull-request/pull-request-sync"
);
const { syncDeliveryRevert } = await import(
    "@/(shared)/lib/pull-request/delivery-revert-state"
);
const { notifyPullRequest } = await import(
    "@/(shared)/lib/board-notifications"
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
} as unknown as Parameters<typeof syncCardPullRequest>[0]["board"];
const NOW = new Date("2026-11-30T10:00:00.000Z");
const AT = NOW.toISOString();
const OCTO = { userId: "p-owner", login: "octo" };
const SHA_LENGTH = 40;
const REVERT_NUMBER = 15;
const SHA = "a".repeat(SHA_LENGTH);
const WITHIN_INTERVAL_MS = 30_000;
const PAST_INTERVAL_MS = 61_000;
const INTERVAL_MS = 60_000;
const WITHIN_FLOOR_MS = 2000;
const FIRST_CARD_NUMBER = 100;
const CARDS_SEEDED = 7;
const CHECKS_PER_READ = 5;
const AGE_STEP_MS = 100_000;
const OLDEST_AGE_STEPS = 10;

const remote = (extra: Partial<GithubPullRequest> = {}): GithubPullRequest => ({
    number: 12,
    url: "https://github.com/agent-board-demo/sample-app/pull/12",
    title: "Busca",
    draft: true,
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
    draft: true,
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
    checks: [
        {
            app: "fake-ci",
            name: "CI",
            conclusion: "success",
            headSha: SHA,
            at: AT,
            url: null,
        },
    ],
    reviews: [],
    commentRunsAt: [],
    unhandledCommentAt: null,
    ...extra,
});

const suites = [
    {
        id: 1,
        app: "fake-ci",
        name: "CI",
        conclusion: "success",
        headSha: SHA,
        at: AT,
    },
];

let cards: FakeCardRepository;

const seed = (
    slug: string,
    pullRequest: CardPullRequest | null = stored(),
    extra: Record<string, unknown> = {}
) =>
    cards.seed(BOARD_ID, slug, {
        lane: "stage",
        stageKey: "pr",
        state: "idle",
        pullRequest:
            pullRequest === null ? null : pullRequestDocument(pullRequest),
        ...extra,
    });

const read = async (id: string) => {
    const card = await cards.repository.findById(id);
    if (card === null) {
        throw new Error("card missing");
    }
    return card;
};

beforeEach(() => {
    cards = createFakeCardRepository();
    cardStore.current = cards;
    clientRef.current = github;
    for (const mock of [
        claimBoardMock,
        findOwnerMock,
        appendMock,
        ...Object.values(github),
    ]) {
        mock.mockReset();
    }
    claimBoardMock.mockResolvedValue(true);
    findOwnerMock.mockResolvedValue({ login: "octo" });
    github.getPullRequest.mockResolvedValue(remote());
    github.compareBehindBy.mockResolvedValue(0);
    github.listCheckSuites.mockResolvedValue(suites);
    github.listCommitStatuses.mockResolvedValue([]);
    github.listCheckRuns.mockResolvedValue([]);
    github.findLatestPullRequest.mockResolvedValue(null);
});

describe("reconcilePullRequests gates", () => {
    it("reads nothing when the board has no pull request stage", async () => {
        const withoutPr = {
            ...board,
            config: {
                ...config,
                stages: config.stages.filter((stage) => !stage.pullRequest),
            },
        };

        await reconcilePullRequests(withoutPr, null, NOW);

        expect(claimBoardMock).not.toHaveBeenCalled();
    });

    it("reads nothing without the GitHub App", async () => {
        clientRef.current = null;

        await reconcilePullRequests(board, null, NOW);

        expect(claimBoardMock).not.toHaveBeenCalled();
    });

    it("reads nothing inside the interval of the last check", async () => {
        const recent = new Date(NOW.getTime() - WITHIN_INTERVAL_MS);
        const listByStage = vi.spyOn(cards.repository, "listByStage");

        await reconcilePullRequests(
            board,
            {
                revision: 1,
                activeRunCount: 0,
                pullRequestCheckedAt: recent,
                clockMovedAt: null,
                releaseQueue: null,
            },
            NOW
        );

        expect(claimBoardMock).not.toHaveBeenCalled();
        expect(listByStage).not.toHaveBeenCalled();
    });

    it("leaves when another read already holds the board interval", async () => {
        claimBoardMock.mockResolvedValue(false);
        const listByStage = vi.spyOn(cards.repository, "listByStage");

        await reconcilePullRequests(board, null, NOW);

        expect(listByStage).not.toHaveBeenCalled();
        expect(github.getPullRequest).not.toHaveBeenCalled();
    });

    it("checks after the interval and passes the interval to the claim", async () => {
        const old = new Date(NOW.getTime() - PAST_INTERVAL_MS);
        seed("search-cards");

        await reconcilePullRequests(
            board,
            {
                revision: 1,
                activeRunCount: 0,
                pullRequestCheckedAt: old,
                clockMovedAt: null,
                releaseQueue: null,
            },
            NOW
        );

        expect(claimBoardMock).toHaveBeenCalledWith(BOARD_ID, NOW, INTERVAL_MS);
        expect(github.getPullRequest).toHaveBeenCalledTimes(1);
    });
});

describe("reconcilePullRequests selection and writes", () => {
    it("checks at most five cards, the ones checked longest ago", async () => {
        for (let index = 0; index < CARDS_SEEDED; index++) {
            seed(
                `card-${index}`,
                stored({ number: FIRST_CARD_NUMBER + index }),
                {
                    pullRequestCheckedAt: new Date(
                        NOW.getTime() - (OLDEST_AGE_STEPS - index) * AGE_STEP_MS
                    ),
                    clockMovedAt: null,
                }
            );
        }
        github.getPullRequest.mockImplementation((_repo, number: number) =>
            Promise.resolve(remote({ number }))
        );

        await reconcilePullRequests(board, null, NOW);

        const checked = github.getPullRequest.mock.calls.map((call) => call[1]);
        expect(checked.sort()).toEqual(
            Array.from(
                { length: CHECKS_PER_READ },
                (_, index) => FIRST_CARD_NUMBER + index
            )
        );
    });

    it("writes only the check instant when nothing the screen shows changed", async () => {
        const id = seed("search-cards");
        const update = vi.spyOn(cards.repository, "updatePullRequest");
        const before = (await read(id)).updatedAt;

        await reconcilePullRequests(board, null, NOW);

        expect(update).not.toHaveBeenCalled();
        const after = await read(id);
        expect(after.pullRequestCheckedAt).toBe(AT);
        expect(after.updatedAt).toBe(before);
        expect(after.pullRequestSyncedAt).toBeNull();
    });

    it("writes the new state and the synced instant when the pull request changed", async () => {
        const id = seed("search-cards");
        github.getPullRequest.mockResolvedValue(
            remote({ mergeable: true, mergeableState: "clean" })
        );
        github.compareBehindBy.mockResolvedValue(2);

        await reconcilePullRequests(board, null, NOW);

        const card = await read(id);
        expect(card.pullRequest).toMatchObject({
            mergeability: "behind",
            behindBy: 2,
        });
        expect(card.pullRequestSyncedAt).toBe(AT);
    });

    it("moves a card whose pull request was merged on GitHub to Done, with the webhook's text", async () => {
        const id = seed("search-cards");
        github.getPullRequest.mockResolvedValue(
            remote({
                state: "merged",
                closedAt: AT,
                closedByLogin: "octocat",
                mergeCommitSha: "merge-sha",
            })
        );

        await reconcilePullRequests(board, null, NOW);

        const card = await read(id);
        expect(card.lane).toBe("done");
        expect(card.pullRequest?.state).toBe("merged");
        expect(card.pullRequest?.mergeCommitSha).toBe("merge-sha");
        expect(appendMock).toHaveBeenCalledTimes(1);
        expect(appendMock.mock.calls[0][1]).toMatchObject({
            markdown: "PR #12 mergeada por @octocat.",
        });
    });

    it("notifies the conflict once, when the pull request turns into one", async () => {
        vi.mocked(notifyPullRequest).mockClear();
        const id = seed("search-cards");
        github.getPullRequest.mockResolvedValue(
            remote({ mergeable: false, mergeableState: "dirty" })
        );

        await reconcilePullRequests(board, null, NOW);
        await reconcilePullRequests(board, null, NOW);

        expect(notifyPullRequest).toHaveBeenCalledTimes(1);
        expect(vi.mocked(notifyPullRequest).mock.calls[0]?.[0]).toBe(
            "pr_conflict"
        );
        expect(vi.mocked(notifyPullRequest).mock.calls[0]?.[2].id).toBe(id);
    });

    it("notifies the merge of a pull request that was open", async () => {
        vi.mocked(notifyPullRequest).mockClear();
        seed("search-cards");
        github.getPullRequest.mockResolvedValue(
            remote({ state: "merged", closedAt: AT, closedByLogin: "octocat" })
        );

        await reconcilePullRequests(board, null, NOW);

        expect(notifyPullRequest).toHaveBeenCalledWith(
            "pr_merged",
            board,
            expect.objectContaining({ slug: "search-cards" }),
            expect.objectContaining({ number: 12, merged: true })
        );
    });

    it("sends a card whose pull request was closed without merge back to Tasks", async () => {
        const id = seed("search-cards");
        github.getPullRequest.mockResolvedValue(
            remote({ state: "closed", closedAt: AT })
        );

        await reconcilePullRequests(board, null, NOW);

        expect((await read(id)).lane).toBe("tasks");
        expect(appendMock.mock.calls[0][1].markdown).toContain(
            "fechada sem merge"
        );
    });

    it("does not write the closure twice when the webhook already did", async () => {
        const id = seed(
            "search-cards",
            stored({ state: "merged", closedAt: AT, closedByLogin: "octocat" })
        );

        await syncCardPullRequest({
            board,
            card: await read(id),
            force: false,
            now: NOW,
        });

        expect(github.getPullRequest).not.toHaveBeenCalled();
        expect(appendMock).not.toHaveBeenCalled();
    });

    it("keeps a closed pull request on a card with a live run until the run ends", async () => {
        const id = seed("search-cards", stored(), { activeRunId: "r1" });
        github.getPullRequest.mockResolvedValue(
            remote({ state: "merged", closedAt: AT, closedByLogin: "octocat" })
        );

        await reconcilePullRequests(board, null, NOW);

        const card = await read(id);
        expect(card.lane).toBe("stage");
        expect(card.pullRequest?.state).toBe("merged");
    });
});

describe("card without a stored pull request", () => {
    const withError = {
        pullRequestError: { code: "GITHUB_UNAVAILABLE", at: NOW },
    };

    it("goes to Done when the branch pull request was merged", async () => {
        const id = seed("search-cards", null, withError);
        const merged = remote({
            state: "merged",
            closedAt: AT,
            closedByLogin: "octocat",
        });
        github.findLatestPullRequest.mockResolvedValue(merged);
        github.getPullRequest.mockResolvedValue(merged);

        await reconcilePullRequests(board, null, NOW);

        const card = await read(id);
        expect(card.lane).toBe("done");
        expect(card.pullRequestError).toBeNull();
    });

    it("keeps the merge commit of a branch pull request that was already merged", async () => {
        const id = seed("search-cards", null, withError);
        const merged = remote({
            state: "merged",
            closedAt: AT,
            closedByLogin: "octocat",
            mergeCommitSha: "merge-sha-1",
        });
        github.findLatestPullRequest.mockResolvedValue(merged);
        github.getPullRequest.mockResolvedValue(merged);

        await reconcilePullRequests(board, null, NOW);

        expect((await read(id)).pullRequest?.mergeCommitSha).toBe(
            "merge-sha-1"
        );
    });

    it("adopts an open pull request, clears the error and says so", async () => {
        const id = seed("search-cards", null, withError);
        github.findLatestPullRequest.mockResolvedValue(remote());

        await reconcilePullRequests(board, null, NOW);

        const card = await read(id);
        expect(card.pullRequest).toMatchObject({
            number: 12,
            openedByBoard: false,
            dispatchAs: OCTO,
        });
        expect(card.pullRequestError).toBeNull();
        expect(appendMock.mock.calls[0][1].markdown).toContain("adotada");
    });

    it("keeps the error when the branch has no pull request", async () => {
        const id = seed("search-cards", null, withError);

        await reconcilePullRequests(board, null, NOW);

        const card = await read(id);
        expect(card.pullRequest).toBeNull();
        expect(card.pullRequestError?.code).toBe("GITHUB_UNAVAILABLE");
    });

    it("ignores a card without a stored pull request and without an error", async () => {
        seed("search-cards", null);

        await reconcilePullRequests(board, null, NOW);

        expect(github.findLatestPullRequest).not.toHaveBeenCalled();
    });
});

describe("syncCardPullRequest with force", () => {
    it("writes the synced instant even when nothing changed", async () => {
        const id = seed("search-cards");

        const result = await syncCardPullRequest({
            board,
            card: await read(id),
            force: true,
            now: NOW,
        });

        expect(result.ok).toBe(true);
        expect((await read(id)).pullRequestSyncedAt).toBe(AT);
    });

    it("makes one call for two clicks inside the floor", async () => {
        const id = seed("search-cards");
        const click = async (at: Date) =>
            syncCardPullRequest({
                board,
                card: await read(id),
                force: true,
                now: at,
            });

        await click(NOW);
        await click(new Date(NOW.getTime() + WITHIN_FLOOR_MS));

        expect(github.getPullRequest).toHaveBeenCalledTimes(1);
    });

    it("answers with the GitHub error code when a person asked", async () => {
        const id = seed("search-cards");
        github.getPullRequest.mockRejectedValue(
            new GithubApiError("rate_limited")
        );

        const result = await syncCardPullRequest({
            board,
            card: await read(id),
            force: true,
            now: NOW,
        });

        expect(result).toMatchObject({
            ok: false,
            code: "GITHUB_RATE_LIMITED",
            status: 503,
        });
    });

    it("answers GITHUB_APP_NOT_CONFIGURED without the App", async () => {
        clientRef.current = null;
        const id = seed("search-cards");

        const result = await syncCardPullRequest({
            board,
            card: await read(id),
            force: true,
            now: NOW,
        });

        expect(result).toMatchObject({
            ok: false,
            code: "GITHUB_APP_NOT_CONFIGURED",
        });
    });
});

describe("failures of the automatic check", () => {
    it("swallows a GitHub error and leaves the card as it was", async () => {
        const id = seed("search-cards");
        github.getPullRequest.mockRejectedValue(
            new GithubApiError("unavailable")
        );

        const checked = await reconcilePullRequests(board, null, NOW);

        expect(checked.map((card) => card.id)).toEqual([id]);
        expect((await read(id)).pullRequest?.mergeability).toBe("clean");
    });

    it("lets a Firestore error rise", async () => {
        seed("search-cards");
        vi.spyOn(cards.repository, "listByStage").mockRejectedValue(
            Object.assign(new Error("quota"), { code: 8 })
        );

        await expect(reconcilePullRequests(board, null, NOW)).rejects.toThrow(
            "quota"
        );
    });
});

describe("reconcilePullRequests on an open revert", () => {
    it("reads it and leaves it out of the cards the caller acts on", async () => {
        const id = seed(
            "delivered",
            stored({ state: "merged", closedAt: AT }),
            {
                lane: "done",
                stageKey: null,
                deliveryRevert: deliveryRevertDocument({
                    deliveryNumber: 12,
                    requestedBy: OCTO,
                    requestedAt: AT,
                    reason: null,
                    error: null,
                    pullRequest: stored({
                        number: REVERT_NUMBER,
                        mergeability: "unknown",
                    }),
                }),
            }
        );
        github.getPullRequest.mockResolvedValue(
            remote({ number: REVERT_NUMBER })
        );

        const checked = await reconcilePullRequests(board, null, NOW);

        expect(checked).toEqual([]);
        expect(github.getPullRequest.mock.calls[0][1]).toBe(REVERT_NUMBER);
        const card = await read(id);
        expect(card.deliveryRevert?.pullRequest?.mergeability).toBe("clean");
        expect(card.pullRequestCheckedAt).toBe(AT);
    });
});

describe("syncDeliveryRevert with a late answer", () => {
    const revert = (extra: Partial<CardPullRequest>) =>
        deliveryRevertDocument({
            deliveryNumber: 12,
            requestedBy: OCTO,
            requestedAt: AT,
            reason: null,
            error: null,
            pullRequest: stored({ number: REVERT_NUMBER, ...extra }),
        });

    it("does not reopen a revert merged while GitHub was being read", async () => {
        const id = seed(
            "delivered",
            stored({ state: "merged", closedAt: AT }),
            { lane: "done", stageKey: null, deliveryRevert: revert({}) }
        );
        const before = await read(id);
        github.getPullRequest.mockImplementation(async () => {
            await cards.repository.updatePullRequest(id, () => ({
                deliveryRevert: {
                    ...(before.deliveryRevert as NonNullable<
                        typeof before.deliveryRevert
                    >),
                    pullRequest: stored({
                        number: REVERT_NUMBER,
                        state: "merged",
                        closedAt: AT,
                    }),
                },
            }));
            return remote({ number: REVERT_NUMBER });
        });

        await syncDeliveryRevert({
            board,
            card: before,
            force: true,
            respectFloor: false,
        });

        expect((await read(id)).deliveryRevert?.pullRequest?.state).toBe(
            "merged"
        );
        expect(appendMock).not.toHaveBeenCalled();
    });
});
