import { beforeEach, describe, expect, it, vi } from "vitest";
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
    findBoardMock,
    appendMock,
    settleMock,
    commentMock,
    checksMock,
    notifyBaseMock,
    releaseMock,
    notifyReviewMock,
} = vi.hoisted(() => ({
    releaseMock: vi.fn(),
    cardStore: { current: null as FakeCardRepository | null },
    findBoardMock: vi.fn(),
    appendMock: vi.fn(),
    settleMock: vi.fn(),
    commentMock: vi.fn(),
    checksMock: vi.fn(),
    notifyBaseMock: vi.fn(),
    notifyReviewMock: vi.fn(),
}));

// Not `importActual`: the real module reads `@/env`, which validates every variable.
vi.mock("@/(shared)/repositories/repo-setup.repository", () => ({
    repoSetupRepository: {
        findById: vi.fn(() => Promise.resolve(null)),
        deleteForRepository: vi.fn(() => Promise.resolve()),
        save: vi.fn(() => Promise.resolve()),
    },
}));

vi.mock("@/(shared)/lib/board-notifications", () => ({
    notifyStageResult: vi.fn(),
    notifyDiscoveryFinished: vi.fn(),
    notifyCycleFinished: vi.fn(),
    notifyPullRequest: vi.fn(),
    notifyPullRequestReviewed: (...args: unknown[]) =>
        notifyReviewMock(...args),
    notifyBaseChecksFailed: (...args: unknown[]) => notifyBaseMock(...args),
}));

vi.mock("@/(shared)/lib/github/github-client", () => ({
    getGithubClient: () => null,
}));

vi.mock("@/(shared)/repositories/board.repository", () => ({
    boardRepository: {
        findById: (...args: unknown[]) => findBoardMock(...args),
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
    processReleaseQueue: (...args: unknown[]) => releaseMock(...args),
}));

vi.mock("@/(shared)/lib/orchestrator/orchestrator", () => ({
    settlePullRequest: (...args: unknown[]) => settleMock(...args),
    onPullRequestComment: (...args: unknown[]) => commentMock(...args),
}));

vi.mock("@/(shared)/lib/pull-request/pull-request-checks", () => ({
    fixChecksAutomatically: (...args: unknown[]) => checksMock(...args),
}));

const { handlePullRequestWebhook, parsePullRequestWebhook } = await import(
    "@/(shared)/lib/pull-request/pull-request-webhook"
);

const BOARD_ID = "agent-board-demo--sample-app";
const NOW = new Date("2026-11-27T10:00:00.000Z");
const AT = NOW.toISOString();
const PR_NUMBER = 12;
const RELEASE_PR_NUMBER = 99;
const OTHER_PR_NUMBER = 13;
const HOUR_MS = 3_600_000;
const OVER_A_DAY = 25;
const repository = { full_name: "agent-board-demo/sample-app" };
const installation = { id: 1 };

const pullRequestPayload = (action: string, extra = {}) => ({
    action,
    number: 12,
    pull_request: {
        number: 12,
        title: "Busca",
        draft: true,
        merged: false,
        merged_by: null,
        commits: 4,
        head: { ref: "feat/search-cards", sha: "sha-2" },
        ...extra,
    },
    repository,
    installation,
    sender: { login: "closer" },
});

const REVIEW_ID = 501;
const reviewPayload = (
    state: string,
    body: string | null = null,
    review: Record<string, unknown> = {}
) => ({
    action: "submitted",
    review: {
        id: REVIEW_ID,
        user: { login: "qa-pr-flow", id: 77, type: "User" },
        state,
        body,
        ...review,
    },
    pull_request: { number: 12 },
    repository,
    installation,
});

const commentPayload = (withPullRequest = true) => ({
    action: "created",
    issue: {
        number: 12,
        ...(withPullRequest ? { pull_request: { url: "x" } } : {}),
    },
    comment: { user: { login: "reviewer" } },
    repository,
    installation,
});

const checkSuitePayload = (
    conclusion: string | null,
    numbers = [PR_NUMBER],
    headBranch?: string
) => ({
    action: "completed",
    check_suite: {
        id: 9,
        head_branch: headBranch,
        head_sha: "sha-1",
        conclusion,
        app: { slug: "github-actions", name: "GitHub Actions" },
        pull_requests: numbers.map((number) => ({ number })),
    },
    repository,
    installation,
});

const statusPayload = (sha = "sha-1", state = "failure") => ({
    sha,
    context: "Vercel – app",
    state,
    description: "Rate limited",
    target_url: "https://vercel.com/acme/app/9xYz",
    repository,
    installation,
});

const deploymentPayload = (
    status: Record<string, unknown> = {},
    sha = "sha-1"
) => ({
    action: "created",
    deployment_status: {
        id: 9001,
        state: "success",
        environment_url: "https://app-preview.example.com",
        target_url: "https://deploys.example.com/app",
        ...status,
    },
    deployment: { id: 42, sha, environment: "Preview – app" },
    repository,
    installation,
});

describe("parsePullRequestWebhook", () => {
    const parse = (event: string, payload: unknown) =>
        parsePullRequestWebhook(event, payload, NOW);

    it("reads a merge with who merged it", () => {
        expect(
            parse(
                "pull_request",
                pullRequestPayload("closed", {
                    merged: true,
                    merged_by: { login: "merger" },
                })
            )
        ).toEqual({
            repositoryFullName: "agent-board-demo/sample-app",
            installationId: 1,
            numbers: [PR_NUMBER],
            event: {
                kind: "closed",
                merged: true,
                byLogin: "merger",
                mergeCommitSha: null,
                at: AT,
            },
        });
    });

    it("reads a close without merge with the sender", () => {
        expect(
            parse("pull_request", pullRequestPayload("closed"))
        ).toMatchObject({
            event: { kind: "closed", merged: false, byLogin: "closer" },
        });
    });

    it.each([
        ["synchronize", { kind: "synchronize", headSha: "sha-2", commits: 4 }],
        ["edited", { kind: "edited", title: "Busca" }],
        ["reopened", { kind: "reopened" }],
        ["ready_for_review", { kind: "ready_for_review" }],
        ["converted_to_draft", { kind: "converted_to_draft" }],
    ])("reads pull_request.%s", (action, event) => {
        expect(parse("pull_request", pullRequestPayload(action))).toMatchObject(
            { event }
        );
    });

    it("ignores the pull request actions the board does not use", () => {
        expect(parse("pull_request", pullRequestPayload("labeled"))).toBeNull();
    });

    it("reads reviews in lower case, with or without a body", () => {
        expect(
            parse("pull_request_review", reviewPayload("APPROVED"))
        ).toMatchObject({
            event: {
                kind: "review_submitted",
                login: "qa-pr-flow",
                state: "approved",
                hasBody: false,
            },
        });
        expect(
            parse(
                "pull_request_review",
                reviewPayload("changes_requested", "Fix it")
            )
        ).toMatchObject({
            event: { state: "changes_requested", hasBody: true },
        });
        expect(
            parse("pull_request_review", {
                ...reviewPayload("dismissed"),
                action: "dismissed",
            })
        ).toMatchObject({
            event: { kind: "review_dismissed", login: "qa-pr-flow" },
        });
    });

    it("reads the review id, the author and when GitHub got the review", () => {
        expect(
            parse(
                "pull_request_review",
                reviewPayload("approved", null, {
                    submitted_at: "2026-11-27T09:00:00Z",
                })
            )
        ).toMatchObject({
            event: {
                reviewId: REVIEW_ID,
                authorId: "77",
                byBot: false,
                at: "2026-11-27T09:00:00.000Z",
            },
        });
        expect(
            parse(
                "pull_request_review",
                reviewPayload("approved", null, {
                    user: { login: "ci[bot]" },
                    submitted_at: "yesterday",
                })
            )
        ).toMatchObject({ event: { authorId: null, byBot: true, at: AT } });
        expect(
            parse(
                "pull_request_review",
                reviewPayload("approved", null, {
                    user: { login: "robot", type: "Bot" },
                })
            )
        ).toMatchObject({ event: { byBot: true } });
    });

    it("reads a pull request comment and ignores an issue comment", () => {
        expect(parse("issue_comment", commentPayload())).toMatchObject({
            numbers: [PR_NUMBER],
            event: { kind: "comment", login: "reviewer" },
        });
        expect(parse("issue_comment", commentPayload(false))).toBeNull();
    });

    it("reads a completed suite for every pull request it covers", () => {
        expect(
            parse(
                "check_suite",
                checkSuitePayload("failure", [PR_NUMBER, OTHER_PR_NUMBER])
            )
        ).toMatchObject({
            numbers: [PR_NUMBER, OTHER_PR_NUMBER],
            event: {
                kind: "check_suite_completed",
                app: "github-actions",
                name: "GitHub Actions",
                conclusion: "failure",
                headSha: "sha-1",
            },
        });
        expect(
            parse("check_suite", checkSuitePayload("success", []))
        ).toBeNull();
        expect(parse("check_suite", checkSuitePayload(null))).toBeNull();
    });

    it("reads a suite without a pull request as a base suite, when it names a branch", () => {
        expect(
            parse("check_suite", checkSuitePayload("failure", [], "main"))
        ).toEqual({
            kind: "base",
            repositoryFullName: "agent-board-demo/sample-app",
            installationId: 1,
            suite: {
                id: 9,
                app: "github-actions",
                name: "GitHub Actions",
                conclusion: "failure",
                headSha: "sha-1",
                headBranch: "main",
            },
        });
        expect(
            parse("check_suite", checkSuitePayload("failure", []))
        ).toBeNull();
    });

    it("reads the merge commit of a closed pull request", () => {
        expect(
            parse(
                "pull_request",
                pullRequestPayload("closed", {
                    merged: true,
                    merge_commit_sha: "merge-1",
                })
            )
        ).toMatchObject({
            event: { kind: "closed", mergeCommitSha: "merge-1" },
        });
        expect(
            parse("pull_request", pullRequestPayload("closed"))
        ).toMatchObject({ event: { kind: "closed", mergeCommitSha: null } });
    });

    it("reads a commit status by its head, with no pull request number", () => {
        expect(parse("status", statusPayload())).toEqual({
            repositoryFullName: "agent-board-demo/sample-app",
            installationId: 1,
            numbers: [],
            headSha: "sha-1",
            event: {
                kind: "commit_status",
                context: "Vercel – app",
                state: "failure",
                description: "Rate limited",
                url: "https://vercel.com/acme/app/9xYz",
                headSha: "sha-1",
                at: AT,
            },
        });
        expect(parse("status", { sha: "sha-1" })).toBe("invalid");
    });

    it("reads a deployment status by its head and prefers environment_url", () => {
        expect(parse("deployment_status", deploymentPayload())).toEqual({
            repositoryFullName: "agent-board-demo/sample-app",
            installationId: 1,
            numbers: [],
            headSha: "sha-1",
            event: {
                kind: "deployment_status",
                environment: "Preview – app",
                state: "success",
                url: "https://app-preview.example.com/",
                deploymentId: 42,
                statusId: 9001,
                headSha: "sha-1",
                at: AT,
            },
        });
    });

    it("falls back to target_url and drops links that are not http(s)", () => {
        const url = (status: Record<string, unknown>) =>
            (
                parse("deployment_status", deploymentPayload(status)) as {
                    event: { url: string | null };
                }
            ).event.url;
        expect(url({ environment_url: "" })).toBe(
            "https://deploys.example.com/app"
        );
        expect(url({ environment_url: null })).toBe(
            "https://deploys.example.com/app"
        );
        expect(
            url({
                environment_url: "javascript:alert(1)",
                target_url: undefined,
            })
        ).toBeNull();
    });

    it("ignores inactive and unknown states and refuses a payload without deployment", () => {
        expect(
            parse("deployment_status", deploymentPayload({ state: "inactive" }))
        ).toBeNull();
        expect(
            parse("deployment_status", deploymentPayload({ state: "weird" }))
        ).toBeNull();
        expect(
            parse("deployment_status", {
                deployment_status: { id: 1, state: "success" },
            })
        ).toBe("invalid");
    });

    it("reads a commit status without target_url as having no link", () => {
        const { target_url: _omitted, ...payload } = statusPayload();

        expect(parse("status", payload)).toMatchObject({
            event: { kind: "commit_status", url: null },
        });
    });

    it("answers invalid for a payload out of shape", () => {
        expect(parse("pull_request", { action: "closed" })).toBe("invalid");
        expect(parse("check_suite", { action: "completed" })).toBe("invalid");
    });
});

describe("handlePullRequestWebhook", () => {
    let cards: FakeCardRepository;

    const board = {
        id: BOARD_ID,
        repository: {
            installationId: 1,
            owner: "agent-board-demo",
            name: "sample-app",
            fullName: "agent-board-demo/sample-app",
        },
    };

    const seedWithPullRequest = (extra: Record<string, unknown> = {}) =>
        cards.seed(BOARD_ID, "search-cards", {
            lane: "stage",
            stageKey: "pr",
            state: "idle",
            pullRequest: pullRequestDocument({
                number: 12,
                url: "https://github.com/agent-board-demo/sample-app/pull/12",
                title: "Busca",
                draft: true,
                state: "open",
                headRef: "feat/search-cards",
                baseRef: "main",
                headSha: "sha-1",
                commits: 3,
                openedAt: AT,
                openedByBoard: true,
                dispatchAs: { userId: "p-owner", login: "octo" },
                closedAt: null,
                closedByLogin: null,
                nodeId: null,
                mergeability: "unknown",
                behindBy: null,
                checks: [],
                reviews: [],
                commentRunsAt: [],
                unhandledCommentAt: null,
            }),
            ...extra,
        });

    const handle = (event: string, payload: unknown) =>
        handlePullRequestWebhook(event, payload, {
            delivery: "d-1",
            now: NOW,
        });

    beforeEach(() => {
        cards = createFakeCardRepository();
        cardStore.current = cards;
        for (const mock of [
            findBoardMock,
            appendMock,
            settleMock,
            commentMock,
            checksMock,
            notifyBaseMock,
            releaseMock,
            notifyReviewMock,
        ]) {
            mock.mockReset();
        }
        findBoardMock.mockResolvedValue(board);
        appendMock.mockResolvedValue({ ok: true });
    });

    it("records a merge, writes it on the timeline and settles the card", async () => {
        const id = seedWithPullRequest();

        const result = await handle(
            "pull_request",
            pullRequestPayload("closed", {
                merged: true,
                merged_by: { login: "merger" },
            })
        );

        expect(result).toEqual({ ok: true, handled: true });
        const card = await cards.repository.findById(id);
        expect(card?.pullRequest).toMatchObject({
            state: "merged",
            closedByLogin: "merger",
        });
        expect(appendMock.mock.calls[0][1].markdown).toBe(
            "PR #12 mergeada por @merger."
        );
        expect(settleMock).toHaveBeenCalledWith(board, id);
        expect(commentMock).not.toHaveBeenCalled();
    });

    it("releases the dependents after a merge, not after a plain close", async () => {
        seedWithPullRequest();
        await handle("pull_request", pullRequestPayload("closed"));
        expect(releaseMock).not.toHaveBeenCalled();

        seedWithPullRequest();
        await handle(
            "pull_request",
            pullRequestPayload("closed", {
                merged: true,
                merged_by: { login: "merger" },
            })
        );
        expect(releaseMock).toHaveBeenCalledWith(BOARD_ID);
    });

    it("writes a close without merge on the timeline", async () => {
        seedWithPullRequest();

        await handle("pull_request", pullRequestPayload("closed"));

        expect(appendMock.mock.calls[0][1].markdown).toBe(
            "PR #12 fechada sem merge por @closer."
        );
    });

    it("writes a redelivered close on the timeline once and still settles the card", async () => {
        const id = seedWithPullRequest();
        const merge = pullRequestPayload("closed", {
            merged: true,
            merged_by: { login: "merger" },
        });

        await handle("pull_request", merge);
        const result = await handle("pull_request", merge);

        expect(result).toEqual({ ok: true, handled: true });
        expect(appendMock).toHaveBeenCalledTimes(1);
        expect(settleMock).toHaveBeenCalledTimes(2);
        expect(settleMock).toHaveBeenLastCalledWith(board, id);
    });

    it("runs the comment command on a comment and on a change request", async () => {
        const id = seedWithPullRequest();

        await handle("issue_comment", commentPayload());
        await handle("pull_request_review", reviewPayload("changes_requested"));

        expect(commentMock).toHaveBeenCalledTimes(2);
        expect(commentMock).toHaveBeenCalledWith(board, id, NOW);
        const card = await cards.repository.findById(id);
        expect(card?.pullRequest?.reviews).toEqual([
            {
                login: "qa-pr-flow",
                state: "changes_requested",
                at: AT,
                reviewId: REVIEW_ID,
            },
        ]);
    });

    const REVIEW_KEY = `${BOARD_ID}__search-cards_12_${REVIEW_ID}`;

    it.each([
        ["approved", "@qa-pr-flow aprovou a PR #12."],
        ["changes_requested", "@qa-pr-flow pediu mudanças na PR #12."],
    ])("writes and announces a %s review", async (state, markdown) => {
        seedWithPullRequest();

        await handle("pull_request_review", reviewPayload(state));

        expect(appendMock).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({ type: "update", markdown }),
            { eventId: `pr-review_${REVIEW_KEY}` }
        );
        expect(notifyReviewMock).toHaveBeenCalledWith(
            board,
            expect.objectContaining({ slug: "search-cards" }),
            {
                dedupeKey: REVIEW_KEY,
                number: 12,
                state,
                reviewer: { login: "qa-pr-flow", githubId: "77" },
            }
        );
    });

    it("writes the review before the comment command it starts", async () => {
        seedWithPullRequest();

        await handle("pull_request_review", reviewPayload("changes_requested"));

        expect(appendMock.mock.invocationCallOrder[0]).toBeLessThan(
            commentMock.mock.invocationCallOrder[0]
        );
    });

    it("writes the review of a bot without announcing it", async () => {
        seedWithPullRequest();

        await handle(
            "pull_request_review",
            reviewPayload("approved", null, {
                user: { login: "ci[bot]", type: "Bot" },
            })
        );

        expect(appendMock).toHaveBeenCalledTimes(1);
        expect(notifyReviewMock).not.toHaveBeenCalled();
    });

    it("says nothing about a comment, a dismissal or a review of a closed pull request", async () => {
        seedWithPullRequest();

        await handle("pull_request_review", reviewPayload("commented", "Hm"));
        await handle("pull_request_review", {
            ...reviewPayload("dismissed"),
            action: "dismissed",
        });
        await handle("pull_request", pullRequestPayload("closed"));
        appendMock.mockClear();
        await handle("pull_request_review", reviewPayload("approved"));

        expect(appendMock).not.toHaveBeenCalled();
        expect(notifyReviewMock).not.toHaveBeenCalled();
    });

    it("records a review the person already replaced without announcing it", async () => {
        const id = seedWithPullRequest();
        await handle("pull_request_review", reviewPayload("approved"));
        appendMock.mockClear();
        notifyReviewMock.mockClear();

        await handle(
            "pull_request_review",
            reviewPayload("changes_requested", null, {
                id: REVIEW_ID - 1,
                submitted_at: new Date(NOW.getTime() - HOUR_MS).toISOString(),
            })
        );

        expect(appendMock.mock.calls[0]?.[1].markdown).toBe(
            "@qa-pr-flow pediu mudanças na PR #12."
        );
        expect(notifyReviewMock).not.toHaveBeenCalled();
        expect(
            (await cards.repository.findById(id))?.pullRequest?.reviews[0]
                ?.state
        ).toBe("approved");
    });

    it("completes on the redelivery when the timeline write failed", async () => {
        seedWithPullRequest();
        const payload = reviewPayload("changes_requested");
        appendMock.mockRejectedValueOnce(new Error("firestore down"));

        const failed = await handle("pull_request_review", payload);

        expect(failed).toMatchObject({ ok: false, status: 503 });
        expect(notifyReviewMock).not.toHaveBeenCalled();
        expect(commentMock).not.toHaveBeenCalled();

        const retried = await handle("pull_request_review", payload);

        expect(retried).toEqual({ ok: true, handled: true });
        expect(appendMock.mock.calls[1]?.[2]).toEqual({
            eventId: `pr-review_${REVIEW_KEY}`,
        });
        expect(notifyReviewMock).toHaveBeenCalledTimes(1);
        expect(commentMock).toHaveBeenCalledTimes(1);
    });

    it("only records an approval without text", async () => {
        const id = seedWithPullRequest();

        await handle("pull_request_review", reviewPayload("approved"));

        expect(commentMock).not.toHaveBeenCalled();
        expect(
            (await cards.repository.findById(id))?.pullRequest?.reviews[0]
                ?.state
        ).toBe("approved");
    });

    it("records a check suite", async () => {
        const id = seedWithPullRequest();

        await handle("check_suite", checkSuitePayload("failure"));

        expect(
            (await cards.repository.findById(id))?.pullRequest?.checks
        ).toEqual([
            {
                app: "github-actions",
                name: "GitHub Actions",
                conclusion: "failure",
                headSha: "sha-1",
                at: AT,
            },
        ]);
    });

    it("hands the card to the automatic checks fix when a check suite completes", async () => {
        const id = seedWithPullRequest();

        await handle("check_suite", checkSuitePayload("failure"));
        await handle("issue_comment", commentPayload());

        expect(checksMock).toHaveBeenCalledTimes(1);
        expect(checksMock).toHaveBeenCalledWith(
            board,
            expect.objectContaining({ id }),
            NOW
        );
    });

    it("keeps the merge commit of a merge and completes one a merge by the board left out", async () => {
        const id = seedWithPullRequest();

        await handle(
            "pull_request",
            pullRequestPayload("closed", {
                merged: true,
                merged_by: { login: "merger" },
                merge_commit_sha: "merge-1",
            })
        );

        expect(
            (await cards.repository.findById(id))?.pullRequest
        ).toMatchObject({ state: "merged", mergeCommitSha: "merge-1" });
    });

    describe("on the revert pull request of a delivered card", () => {
        const REVERT_NUMBER = 77;
        const seedReverting = (state: "open" | "closed" = "open") => {
            const delivery = {
                number: 12,
                url: "https://github.com/agent-board-demo/sample-app/pull/12",
                title: "Busca",
                draft: false,
                state: "merged" as const,
                headRef: "feat/search-cards",
                baseRef: "main",
                headSha: "sha-0",
                commits: 3,
                openedAt: AT,
                openedByBoard: true,
                dispatchAs: { userId: "p-owner", login: "octo" },
                closedAt: AT,
                closedByLogin: "octo",
                nodeId: null,
                mergeability: "unknown" as const,
                behindBy: null,
                checks: [],
                reviews: [],
                commentRunsAt: [],
                unhandledCommentAt: null,
            };
            return cards.seed(BOARD_ID, "search-cards", {
                lane: "done",
                stageKey: null,
                state: "idle",
                pullRequest: pullRequestDocument(delivery),
                deliveryRevert: deliveryRevertDocument({
                    deliveryNumber: 12,
                    requestedBy: { userId: "p-op", login: "ana" },
                    requestedAt: AT,
                    reason: null,
                    error: null,
                    pullRequest: {
                        ...delivery,
                        number: REVERT_NUMBER,
                        state,
                        headSha: "sha-1",
                        closedAt: null,
                        closedByLogin: null,
                    },
                }),
            });
        };
        const revertEvent = (action: string, extra = {}) => ({
            ...pullRequestPayload(action, {
                number: REVERT_NUMBER,
                ...extra,
            }),
            number: REVERT_NUMBER,
        });
        const revertOf = async (id: string) =>
            (await cards.repository.findById(id))?.deliveryRevert?.pullRequest;

        it("records the merge once and never settles the card", async () => {
            const id = seedReverting();
            const merge = revertEvent("closed", {
                merged: true,
                merged_by: { login: "merger" },
            });

            await handle("pull_request", merge);
            await handle("pull_request", merge);

            expect((await revertOf(id))?.state).toBe("merged");
            expect(appendMock).toHaveBeenCalledTimes(1);
            expect(appendMock.mock.calls[0][1].markdown).toBe(
                "PR de revert #77 mergeada por @merger. A entrega da PR #12 foi revertida, a pedido de @ana."
            );
            expect(settleMock).not.toHaveBeenCalled();
            expect((await cards.repository.findById(id))?.lane).toBe("done");
        });

        it("follows a close and a reopen", async () => {
            const id = seedReverting();

            await handle("pull_request", revertEvent("closed"));
            expect((await revertOf(id))?.state).toBe("closed");

            await handle("pull_request", revertEvent("reopened"));
            expect((await revertOf(id))?.state).toBe("open");
            expect(settleMock).not.toHaveBeenCalled();
        });

        it("updates checks found by head without fixing them or calling the comment command", async () => {
            const id = seedReverting();

            await handle("status", statusPayload());
            await handle("issue_comment", {
                ...commentPayload(),
                issue: { number: REVERT_NUMBER, pull_request: { url: "x" } },
            });
            await handle("pull_request_review", {
                ...reviewPayload("changes_requested", "Ajuste"),
                pull_request: { number: REVERT_NUMBER },
            });

            expect((await revertOf(id))?.checks).toHaveLength(1);
            expect((await revertOf(id))?.reviews).toHaveLength(1);
            expect(checksMock).not.toHaveBeenCalled();
            expect(commentMock).not.toHaveBeenCalled();
        });
    });

    describe("a check suite on the base branch", () => {
        const MERGED_AT = new Date(NOW.getTime() - HOUR_MS).toISOString();
        const baseBoard = { ...board, config: { baseBranch: "main" } };
        const suite = (conclusion = "failure", branch = "main") =>
            checkSuitePayload(conclusion, [], branch);

        const seedMerged = (extra: Record<string, unknown> = {}) => {
            const id = seedWithPullRequest();
            const document = cards.documents.get(id) as Record<string, unknown>;
            cards.documents.set(id, {
                ...document,
                lane: "done",
                pullRequest: {
                    ...(document.pullRequest as Record<string, unknown>),
                    state: "merged",
                    closedAt: new Date(MERGED_AT),
                    mergeCommitSha: "sha-1",
                    ...extra,
                },
            });
            return id;
        };

        beforeEach(() => {
            findBoardMock.mockResolvedValue(baseBoard);
        });

        it("records the failure once, writes the timeline and notifies", async () => {
            const id = seedMerged();

            expect(await handle("check_suite", suite())).toEqual({
                ok: true,
                handled: true,
            });
            expect(await handle("check_suite", suite("timed_out"))).toEqual({
                ok: true,
                handled: false,
            });

            const card = await cards.repository.findById(id);
            expect(card?.pullRequest?.baseCheckFailure).toEqual({
                app: "github-actions",
                name: "GitHub Actions",
                conclusion: "failure",
                url: "https://github.com/agent-board-demo/sample-app/commit/sha-1/checks?check_suite_id=9",
                at: AT,
            });
            expect(appendMock).toHaveBeenCalledTimes(1);
            expect(appendMock.mock.calls[0][1].markdown).toBe(
                "O CI de main falhou depois do merge da PR #12: [GitHub Actions](https://github.com/agent-board-demo/sample-app/commit/sha-1/checks?check_suite_id=9)."
            );
            expect(notifyBaseMock).toHaveBeenCalledTimes(1);
            expect(notifyBaseMock).toHaveBeenCalledWith(
                baseBoard,
                expect.objectContaining({ id })
            );
        });

        it.each(["success", "neutral", "skipped", "cancelled"])(
            "leaves the card alone on a %s suite",
            async (conclusion) => {
                const id = seedMerged();

                expect(await handle("check_suite", suite(conclusion))).toEqual({
                    ok: true,
                    handled: false,
                });

                expect(
                    (await cards.repository.findById(id))?.pullRequest
                        ?.baseCheckFailure
                ).toBeNull();
                expect(appendMock).not.toHaveBeenCalled();
                expect(notifyBaseMock).not.toHaveBeenCalled();
            }
        );

        it("ignores a suite of another branch without reading the cards", async () => {
            seedMerged();
            const listSpy = vi.spyOn(cards.repository, "listByBoard");

            expect(
                await handle("check_suite", suite("failure", "feat/other"))
            ).toEqual({ ok: true, handled: false });

            expect(listSpy).not.toHaveBeenCalled();
        });

        it("does not reach the merged card when an open pull request lists the suite", async () => {
            const id = seedMerged();

            expect(
                await handle(
                    "check_suite",
                    checkSuitePayload("failure", [RELEASE_PR_NUMBER], "main")
                )
            ).toEqual({ ok: true, handled: false });

            expect(
                (await cards.repository.findById(id))?.pullRequest
                    ?.baseCheckFailure
            ).toBeNull();
            expect(appendMock).not.toHaveBeenCalled();
            expect(notifyBaseMock).not.toHaveBeenCalled();
        });

        it("ignores a suite that names no branch", async () => {
            seedMerged();

            expect(
                await handle("check_suite", checkSuitePayload("failure", []))
            ).toEqual({ ok: true, handled: false });

            expect(notifyBaseMock).not.toHaveBeenCalled();
        });

        it("ignores a suite on another commit and a merge older than a day", async () => {
            seedMerged({ mergeCommitSha: "other" });
            expect(await handle("check_suite", suite())).toEqual({
                ok: true,
                handled: false,
            });

            const old = new Date(NOW.getTime() - HOUR_MS * OVER_A_DAY);
            cards.documents.clear();
            seedMerged({ closedAt: old });
            expect(await handle("check_suite", suite())).toEqual({
                ok: true,
                handled: false,
            });
            expect(notifyBaseMock).not.toHaveBeenCalled();
        });
    });

    describe("a commit status", () => {
        it("lands on the open card whose head it names and hands it to the checks fix", async () => {
            const id = seedWithPullRequest();
            seedWithPullRequest({ slug: "other" });

            const result = await handle("status", statusPayload());

            expect(result).toEqual({ ok: true, handled: true });
            expect(
                (await cards.repository.findById(id))?.pullRequest?.checks
            ).toEqual([
                {
                    app: "Vercel – app",
                    name: "Vercel – app",
                    conclusion: "failure",
                    headSha: "sha-1",
                    at: AT,
                    source: "status",
                    description: "Rate limited",
                    url: "https://vercel.com/acme/app/9xYz",
                },
            ]);
            expect(checksMock).toHaveBeenCalledWith(
                board,
                expect.objectContaining({ id }),
                NOW
            );
        });

        it("ignores a head no open pull request has", async () => {
            seedWithPullRequest();

            const result = await handle("status", statusPayload("sha-9"));

            expect(result).toEqual({ ok: true, handled: false });
            expect(checksMock).not.toHaveBeenCalled();
        });

        it("ignores a closed pull request", async () => {
            const id = seedWithPullRequest();
            await handle(
                "pull_request",
                pullRequestPayload("closed", { merged: false })
            );
            checksMock.mockClear();

            const result = await handle("status", statusPayload());

            expect(result).toEqual({ ok: true, handled: false });
            expect(
                (await cards.repository.findById(id))?.pullRequest?.checks
            ).toEqual([]);
        });

        it("ignores an event from another installation", async () => {
            seedWithPullRequest();

            const result = await handle("status", {
                ...statusPayload(),
                installation: { id: 99 },
            });

            expect(result).toEqual({ ok: true, handled: false });
        });
    });

    describe("a deployment status", () => {
        it("lands on the open card whose head it names, without the checks fix", async () => {
            const id = seedWithPullRequest();

            const result = await handle(
                "deployment_status",
                deploymentPayload()
            );

            expect(result).toEqual({ ok: true, handled: true });
            expect(
                (await cards.repository.findById(id))?.pullRequest?.previews
            ).toEqual([
                {
                    environment: "Preview – app",
                    state: "success",
                    url: "https://app-preview.example.com/",
                    deploymentId: 42,
                    statusId: 9001,
                    headSha: "sha-1",
                    at: AT,
                },
            ]);
            expect(checksMock).not.toHaveBeenCalled();
        });

        it("ignores a head no open pull request has", async () => {
            seedWithPullRequest();

            const result = await handle(
                "deployment_status",
                deploymentPayload({}, "sha-9")
            );

            expect(result).toEqual({ ok: true, handled: false });
        });

        it("ignores an event from another installation", async () => {
            seedWithPullRequest();

            const result = await handle("deployment_status", {
                ...deploymentPayload(),
                installation: { id: 99 },
            });

            expect(result).toEqual({ ok: true, handled: false });
        });

        it("keeps the stored preview when the deployment goes inactive", async () => {
            const id = seedWithPullRequest();
            await handle("deployment_status", deploymentPayload());

            const result = await handle(
                "deployment_status",
                deploymentPayload({ id: 9002, state: "inactive" })
            );

            expect(result).toEqual({ ok: true, handled: false });
            const previews = (await cards.repository.findById(id))?.pullRequest
                ?.previews;
            expect(previews).toHaveLength(1);
            expect(previews?.[0]).toMatchObject({
                state: "success",
                statusId: 9001,
            });
        });

        it("keeps one preview per environment", async () => {
            const id = seedWithPullRequest();
            await handle("deployment_status", deploymentPayload());
            await handle("deployment_status", {
                ...deploymentPayload({ id: 9100 }),
                deployment: {
                    id: 43,
                    sha: "sha-1",
                    environment: "Preview – api",
                },
            });

            const previews = (await cards.repository.findById(id))?.pullRequest
                ?.previews;

            expect(previews?.map((item) => item.environment).sort()).toEqual([
                "Preview – api",
                "Preview – app",
            ]);
        });

        it("does not let a late status undo a newer one", async () => {
            const id = seedWithPullRequest();
            await handle("deployment_status", deploymentPayload());

            await handle(
                "deployment_status",
                deploymentPayload({ id: 9000, state: "pending" })
            );

            const previews = (await cards.repository.findById(id))?.pullRequest
                ?.previews;
            expect(previews).toHaveLength(1);
            expect(previews?.[0]).toMatchObject({
                state: "success",
                statusId: 9001,
            });
        });

        it("answers 400 GITHUB_WEBHOOK_PAYLOAD_INVALID when the deployment is missing", async () => {
            seedWithPullRequest();

            const result = await handle("deployment_status", {
                deployment_status: { id: 1, state: "success" },
                repository,
                installation,
            });

            expect(result).toMatchObject({
                ok: false,
                code: "GITHUB_WEBHOOK_PAYLOAD_INVALID",
            });
        });

        it("writes nothing on a card whose pull request is closed", async () => {
            const id = seedWithPullRequest();
            await handle(
                "pull_request",
                pullRequestPayload("closed", { merged: false })
            );

            const result = await handle(
                "deployment_status",
                deploymentPayload()
            );

            expect(result).toEqual({ ok: true, handled: false });
            expect(
                (await cards.repository.findById(id))?.pullRequest?.previews ??
                    []
            ).toEqual([]);
        });
    });

    describe("a push", () => {
        const seedEscalated = (activeRunId: string | null) => {
            const id = seedWithPullRequest();
            const document = cards.documents.get(id) as Record<string, unknown>;
            cards.documents.set(id, {
                ...document,
                state: "waiting_input",
                activeRunId,
                pendingAsk: null,
                pullRequest: {
                    ...(document.pullRequest as Record<string, unknown>),
                    checksAttempts: 2,
                    checksEscalatedSha: "sha-1",
                },
            });
            return id;
        };

        it("resets the attempts and releases an escalated card when no run is active", async () => {
            const id = seedEscalated(null);

            await handle("pull_request", pullRequestPayload("synchronize"));

            const card = await cards.repository.findById(id);
            expect(card?.pullRequest?.checksAttempts).toBe(0);
            expect(card?.pullRequest?.headSha).toBe("sha-2");
            expect(card?.state).toBe("idle");
        });

        it("keeps the attempts while a run is active, since the agent pushes during its run", async () => {
            const id = seedEscalated("run-1");

            await handle("pull_request", pullRequestPayload("synchronize"));

            const card = await cards.repository.findById(id);
            expect(card?.pullRequest?.checksAttempts).toBe(2);
            expect(card?.state).toBe("waiting_input");
        });
    });

    it("ignores an event from another installation", async () => {
        const id = seedWithPullRequest();

        const result = await handle("pull_request", {
            ...pullRequestPayload("closed"),
            installation: { id: 99 },
        });

        expect(result).toEqual({ ok: true, handled: false });
        expect((await cards.repository.findById(id))?.pullRequest?.state).toBe(
            "open"
        );
    });

    it("ignores a repository without a board and a pull request without a card", async () => {
        findBoardMock.mockResolvedValueOnce(null);
        expect(
            await handle("pull_request", pullRequestPayload("closed"))
        ).toEqual({ ok: true, handled: false });

        expect(
            await handle("pull_request", pullRequestPayload("closed"))
        ).toEqual({ ok: true, handled: false });
    });

    it("answers 400 for a payload out of shape", async () => {
        expect(await handle("pull_request", { action: "closed" })).toEqual({
            ok: false,
            code: "GITHUB_WEBHOOK_PAYLOAD_INVALID",
            status: 400,
        });
    });

    it("answers 503 when the card cannot be written", async () => {
        seedWithPullRequest();
        findBoardMock.mockRejectedValue(new Error("firestore down"));

        expect(
            await handle("pull_request", pullRequestPayload("closed"))
        ).toEqual({
            ok: false,
            code: "GITHUB_WEBHOOK_PROCESSING_FAILED",
            status: 503,
        });
    });
});
