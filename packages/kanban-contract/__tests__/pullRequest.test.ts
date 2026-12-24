import { describe, expect, it } from "vitest";
import {
    applyBaseCheckFailure,
    applyPullRequestEvent,
    applyPullRequestSnapshot,
    autoChecksDecision,
    autoConflictHead,
    BASE_CHECKS_WATCH_MS,
    type BaseCheckSuite,
    baseChecksWatching,
    type CardPullRequest,
    canRunPrComment,
    checkLinkHost,
    checkLinkOf,
    checksSettled,
    commitStatusCheck,
    failedChecks,
    findCheckLink,
    headChecks,
    headPreviews,
    isFailureConclusion,
    isPrCommentTrigger,
    MAX_AUTO_CHECK_FIX_RUNS_PER_DAY,
    MAX_AUTO_CONFLICT_RUNS,
    MAX_PREVIEW_URL_LENGTH,
    MAX_PULL_REQUEST_CHECKS,
    MAX_PULL_REQUEST_PREVIEWS,
    MAX_PULL_REQUEST_REVIEWS,
    type PullRequestEvent,
    type PullRequestReviewState,
    type PullRequestSnapshot,
    personPushPatch,
    previewSummary,
    pruneCommentRuns,
    pullRequestActionRefusal,
    pullRequestSnapshotChanged,
    resolveMergeability,
    resolvePullRequestClosure,
    STALE_PENDING_STATUS_MS,
    safePreviewUrl,
    settleUnfixableChecks,
    summarizeChecks,
    summarizeReviews,
} from "../src/pullRequest";

const AT = "2026-11-27T10:00:00.000Z";

const EXTRA = 3;
const MINUTE_MS = 60_000;
const STALE_AFTER_MS = STALE_PENDING_STATUS_MS + MINUTE_MS;

const pullRequest = (
    extra: Partial<CardPullRequest> = {}
): CardPullRequest => ({
    number: 12,
    url: "https://github.com/acme/app/pull/12",
    title: "Login",
    draft: true,
    state: "open",
    headRef: "feat/login",
    baseRef: "main",
    headSha: "sha-1",
    commits: 3,
    openedAt: AT,
    openedByBoard: true,
    dispatchAs: { userId: "u1", login: "octo" },
    closedAt: null,
    closedByLogin: null,
    nodeId: "PR_node",
    mergeability: "clean",
    behindBy: 0,
    checks: [],
    reviews: [],
    commentRunsAt: [],
    unhandledCommentAt: null,
    ...extra,
});

describe("resolvePullRequestClosure", () => {
    const card = (
        state: CardPullRequest["state"],
        activeRunId: string | null = null,
        stageKey: string | null = "pr"
    ) => ({
        lane: "stage" as const,
        stageKey,
        activeRunId,
        pullRequest: { state },
    });

    it("takes a merged card to Done and a closed one back to Tasks", () => {
        expect(resolvePullRequestClosure(card("merged"), "pr")).toEqual({
            lane: "done",
        });
        expect(resolvePullRequestClosure(card("closed"), "pr")).toEqual({
            lane: "tasks",
        });
    });

    it("takes a discarding card to Discarded, recorded only when merged", () => {
        const discarding = { discard: { pending: true } };
        expect(
            resolvePullRequestClosure(
                { ...card("merged"), ...discarding },
                "pr"
            )
        ).toEqual({ lane: "discarded", recorded: true });
        expect(
            resolvePullRequestClosure(
                { ...card("closed"), ...discarding },
                "pr"
            )
        ).toEqual({ lane: "discarded", recorded: false });
        expect(
            resolvePullRequestClosure(
                { ...card("merged"), discard: { pending: false } },
                "pr"
            )
        ).toEqual({ lane: "done" });
    });

    it("waits for a live run and leaves an open pull request alone", () => {
        expect(
            resolvePullRequestClosure(card("merged", "run-1"), "pr")
        ).toBeNull();
        expect(resolvePullRequestClosure(card("open"), "pr")).toBeNull();
    });

    it("leaves a card that already left the stage columns", () => {
        expect(
            resolvePullRequestClosure(
                {
                    lane: "tasks",
                    stageKey: null,
                    activeRunId: null,
                    pullRequest: { state: "merged" },
                },
                "pr"
            )
        ).toBeNull();
    });

    it("leaves a card on another stage, whose pull request is history", () => {
        expect(
            resolvePullRequestClosure(card("closed", null, "develop"), "pr")
        ).toBeNull();
        expect(
            resolvePullRequestClosure(card("merged", null, "develop"), "pr")
        ).toBeNull();
        expect(resolvePullRequestClosure(card("merged"), undefined)).toBeNull();
    });
});

describe("comment runs limit", () => {
    const now = new Date("2026-11-27T12:00:00.000Z");
    const runs = [
        "2026-11-27T10:30:00.000Z",
        "2026-11-27T11:10:00.000Z",
        "2026-11-27T11:50:00.000Z",
    ];

    it("only counts the last hour", () => {
        expect(pruneCommentRuns(runs, now)).toEqual(runs.slice(1));
        expect(canRunPrComment(runs, now, runs.length)).toBe(true);
        expect(canRunPrComment(runs, now, 2)).toBe(false);
    });

    it("never runs with the limit at 0", () => {
        expect(canRunPrComment([], now, 0)).toBe(false);
    });
});

describe("summarizeChecks", () => {
    const check = (app: string, conclusion: string, headSha = "sha-1") => ({
        app,
        name: app,
        conclusion,
        headSha,
        at: AT,
    });

    it("headChecks keeps the current head and everything without a head", () => {
        const list = [check("ci", "success"), check("ci", "failure", "old")];
        expect(headChecks(list, "sha-1")).toEqual([list[0]]);
        expect(headChecks(list, null)).toEqual(list);
    });

    it("is pending without a completed suite of the current head", () => {
        expect(summarizeChecks([], "sha-1")).toBe("pending");
        expect(summarizeChecks([check("ci", "failure", "old")], "sha-1")).toBe(
            "pending"
        );
    });

    it("fails when any suite failed", () => {
        expect(
            summarizeChecks(
                [check("ci", "success"), check("lint", "failure")],
                "sha-1"
            )
        ).toBe("failure");
    });

    it("succeeds when every suite succeeded, was neutral or skipped", () => {
        expect(
            summarizeChecks(
                [
                    check("ci", "success"),
                    check("lint", "neutral"),
                    check("x", "skipped"),
                ],
                "sha-1"
            )
        ).toBe("success");
    });
});

describe("summarizeReviews", () => {
    it("lets a change request win over an approval", () => {
        expect(summarizeReviews([])).toBeNull();
        expect(
            summarizeReviews([
                { login: "a", state: "approved", at: AT },
                { login: "b", state: "changes_requested", at: AT },
            ])
        ).toBe("changes_requested");
        expect(
            summarizeReviews([{ login: "a", state: "approved", at: AT }])
        ).toBe("approved");
        expect(
            summarizeReviews([{ login: "a", state: "commented", at: AT }])
        ).toBe("commented");
    });
});

describe("applyPullRequestEvent", () => {
    it("records a merge and a close with who did it", () => {
        expect(
            applyPullRequestEvent(pullRequest(), {
                kind: "closed",
                merged: true,
                byLogin: "x",
                mergeCommitSha: "merge-1",
                at: AT,
            })
        ).toMatchObject({ state: "merged", closedAt: AT, closedByLogin: "x" });
        expect(
            applyPullRequestEvent(pullRequest(), {
                kind: "closed",
                merged: false,
                byLogin: "y",
                mergeCommitSha: null,
                at: AT,
            })
        ).toMatchObject({ state: "closed", closedByLogin: "y" });
    });

    it("keeps the recorded closer when a closed event finds the pull request in the same state", () => {
        const merged = pullRequest({
            state: "merged",
            closedAt: AT,
            closedByLogin: "person",
        });
        expect(
            applyPullRequestEvent(merged, {
                kind: "closed",
                merged: true,
                byLogin: "app[bot]",
                mergeCommitSha: null,
                at: "2026-11-28T10:00:00.000Z",
            })
        ).toEqual(merged);
    });

    it("fills in a missing merge commit without touching who closed it", () => {
        const merged = pullRequest({
            state: "merged",
            closedAt: AT,
            closedByLogin: "person",
        });
        expect(
            applyPullRequestEvent(merged, {
                kind: "closed",
                merged: true,
                byLogin: "app[bot]",
                mergeCommitSha: "merge-1",
                at: "2026-11-28T10:00:00.000Z",
            })
        ).toEqual({ ...merged, mergeCommitSha: "merge-1" });
    });

    it("reopens, toggles the draft and renames", () => {
        const closed = pullRequest({
            state: "closed",
            closedAt: AT,
            closedByLogin: "y",
        });
        expect(
            applyPullRequestEvent(closed, { kind: "reopened", at: AT })
        ).toMatchObject({
            state: "open",
            closedAt: null,
            closedByLogin: null,
        });
        expect(
            applyPullRequestEvent(pullRequest(), {
                kind: "ready_for_review",
                at: AT,
            }).draft
        ).toBe(false);
        expect(
            applyPullRequestEvent(pullRequest({ draft: false }), {
                kind: "converted_to_draft",
                at: AT,
            }).draft
        ).toBe(true);
        expect(
            applyPullRequestEvent(pullRequest(), {
                kind: "edited",
                title: "New",
                at: AT,
            }).title
        ).toBe("New");
    });

    it("drops the checks of the old head on a push", () => {
        const next = applyPullRequestEvent(
            pullRequest({
                checks: [
                    {
                        app: "ci",
                        name: "CI",
                        conclusion: "failure",
                        headSha: "sha-1",
                        at: AT,
                    },
                ],
            }),
            { kind: "synchronize", headSha: "sha-2", commits: 4, at: AT }
        );
        expect(next).toMatchObject({
            headSha: "sha-2",
            commits: 4,
            checks: [],
        });
    });

    const FIRST = 1;
    const SECOND = 2;
    const THIRD = 1 + SECOND;
    const submitted = (
        current: CardPullRequest,
        {
            state,
            reviewId,
            at = AT,
        }: { state: PullRequestReviewState; reviewId: number; at?: string }
    ) =>
        applyPullRequestEvent(current, {
            kind: "review_submitted",
            login: "a",
            state,
            hasBody: false,
            reviewId,
            authorId: null,
            byBot: false,
            at,
        });
    const dismissed = (current: CardPullRequest, reviewId: number) =>
        applyPullRequestEvent(current, {
            kind: "review_dismissed",
            login: "a",
            reviewId,
            at: AT,
        });
    const LATER = "2026-12-30T00:00:00.000Z";
    const EARLIER = "2026-01-01T00:00:00.000Z";

    it("keeps one review per person and removes a dismissed one", () => {
        let current = submitted(pullRequest(), {
            state: "approved",
            reviewId: FIRST,
        });
        current = submitted(current, {
            state: "commented",
            reviewId: SECOND,
            at: LATER,
        });
        expect(current.reviews).toEqual([
            { login: "a", state: "approved", at: AT, reviewId: FIRST },
        ]);
        current = submitted(current, {
            state: "changes_requested",
            reviewId: THIRD,
            at: LATER,
        });
        expect(current.reviews[0]?.state).toBe("changes_requested");
        expect(dismissed(current, THIRD).reviews).toEqual([]);
    });

    it("ignores the same review again and an older one delivered late", () => {
        const current = submitted(pullRequest(), {
            state: "approved",
            reviewId: SECOND,
        });

        expect(
            submitted(current, {
                state: "approved",
                reviewId: SECOND,
                at: LATER,
            })
        ).toEqual(current);
        expect(
            submitted(current, {
                state: "changes_requested",
                reviewId: FIRST,
                at: EARLIER,
            })
        ).toEqual(current);
    });

    it("takes a decision that arrives after a newer comment", () => {
        const current = submitted(pullRequest(), {
            state: "commented",
            reviewId: SECOND,
            at: LATER,
        });

        expect(
            submitted(current, { state: "approved", reviewId: FIRST }).reviews
        ).toEqual([{ login: "a", state: "approved", at: AT, reviewId: FIRST }]);
    });

    it("keeps the review that counts when a superseded one is dismissed", () => {
        const current = submitted(pullRequest(), {
            state: "approved",
            reviewId: SECOND,
        });

        expect(dismissed(current, FIRST).reviews).toEqual(current.reviews);
    });

    it("dismisses by review id when the person changed their login", () => {
        const current = submitted(pullRequest(), {
            state: "changes_requested",
            reviewId: FIRST,
        });

        expect(
            applyPullRequestEvent(current, {
                kind: "review_dismissed",
                login: "a-renamed",
                reviewId: FIRST,
                at: AT,
            }).reviews
        ).toEqual([]);
    });

    it("lets a review stored without an id be replaced or dismissed", () => {
        const current = pullRequest({
            reviews: [{ login: "a", state: "changes_requested", at: LATER }],
        });

        expect(
            submitted(current, { state: "approved", reviewId: FIRST })
                .reviews[0]?.state
        ).toBe("approved");
        expect(dismissed(current, THIRD).reviews).toEqual([]);
    });

    it("keeps one check per app and caps checks and reviews", () => {
        let current = pullRequest();
        for (
            let index = 0;
            index < MAX_PULL_REQUEST_CHECKS + EXTRA;
            index += 1
        ) {
            current = applyPullRequestEvent(current, {
                kind: "check_suite_completed",
                app: `app-${index}`,
                name: "CI",
                conclusion: "success",
                headSha: "sha-1",
                at: AT,
            });
        }
        current = applyPullRequestEvent(current, {
            kind: "check_suite_completed",
            app: "app-12",
            name: "CI",
            conclusion: "failure",
            headSha: "sha-1",
            at: AT,
        });
        expect(current.checks).toHaveLength(MAX_PULL_REQUEST_CHECKS);
        expect(current.checks.at(-1)).toMatchObject({
            app: "app-12",
            conclusion: "failure",
        });

        for (
            let index = 0;
            index < MAX_PULL_REQUEST_REVIEWS + EXTRA;
            index += 1
        ) {
            current = applyPullRequestEvent(current, {
                kind: "review_submitted",
                reviewId: index,
                authorId: null,
                byBot: false,
                login: `p-${index}`,
                state: "commented",
                hasBody: true,
                at: AT,
            });
        }
        expect(current.reviews).toHaveLength(MAX_PULL_REQUEST_REVIEWS);
    });

    it("changes nothing on a comment", () => {
        const current = pullRequest();
        expect(
            applyPullRequestEvent(current, {
                kind: "comment",
                login: "a",
                at: AT,
            })
        ).toBe(current);
    });
});

describe("isPrCommentTrigger", () => {
    it("runs on comments and on reviews that ask for something", () => {
        expect(
            isPrCommentTrigger({ kind: "comment", login: "a", at: AT })
        ).toBe(true);
        const review = (
            state: "approved" | "changes_requested" | "commented",
            hasBody: boolean
        ) =>
            isPrCommentTrigger({
                kind: "review_submitted",
                login: "a",
                state,
                hasBody,
                reviewId: 1,
                authorId: null,
                byBot: false,
                at: AT,
            });
        expect(review("approved", false)).toBe(false);
        expect(review("approved", true)).toBe(true);
        expect(review("changes_requested", false)).toBe(true);
        expect(isPrCommentTrigger({ kind: "ready_for_review", at: AT })).toBe(
            false
        );
    });
});

describe("resolveMergeability", () => {
    const cases: [
        boolean | null,
        string | null,
        number | null,
        ReturnType<typeof resolveMergeability>,
    ][] = [
        [false, "dirty", 0, "conflict"],
        [true, "dirty", 0, "conflict"],
        [null, null, null, "unknown"],
        [true, "unknown", 0, "unknown"],
        [true, "clean", 2, "behind"],
        [true, "behind", 0, "behind"],
        [true, "blocked", 0, "blocked"],
        [true, "unstable", 0, "clean"],
        [true, "clean", 0, "clean"],
    ];

    it.each(cases)(
        "%s / %s / %s -> %s",
        (mergeable, mergeableState, behindBy, expected) => {
            expect(
                resolveMergeability({ mergeable, mergeableState, behindBy })
            ).toBe(expected);
        }
    );
});

describe("applyPullRequestSnapshot", () => {
    const snapshot = (
        extra: Partial<PullRequestSnapshot> = {}
    ): PullRequestSnapshot => ({
        state: "open",
        draft: true,
        title: "Login",
        headSha: "sha-1",
        commits: 3,
        nodeId: "PR_node",
        mergeability: "clean",
        behindBy: 0,
        closedAt: null,
        closedByLogin: null,
        mergeCommitSha: null,
        checks: null,
        ...extra,
    });
    const check = {
        app: "ci",
        name: "CI",
        conclusion: "success",
        headSha: "sha-1",
        at: AT,
    };

    it("drops the stored checks when the head moved and the suites were not read", () => {
        const next = applyPullRequestSnapshot(
            pullRequest({ checks: [check] }),
            snapshot({ headSha: "sha-2" })
        );
        expect(next.checks).toEqual([]);
        expect(next.headSha).toBe("sha-2");
    });

    it("keeps the stored checks on the same head when the suites were not read", () => {
        const next = applyPullRequestSnapshot(
            pullRequest({ checks: [check] }),
            snapshot()
        );
        expect(next.checks).toEqual([check]);
    });

    it("replaces the checks with the suites that were read", () => {
        const next = applyPullRequestSnapshot(
            pullRequest({ checks: [check] }),
            snapshot({ checks: [] })
        );
        expect(next.checks).toEqual([]);
    });

    it("keeps the stored node id when the reading has none", () => {
        const next = applyPullRequestSnapshot(
            pullRequest({ nodeId: "PR_stored" }),
            snapshot({ nodeId: null })
        );
        expect(next.nodeId).toBe("PR_stored");
    });

    it("records the closure", () => {
        const next = applyPullRequestSnapshot(
            pullRequest(),
            snapshot({ state: "merged", closedAt: AT, closedByLogin: "octo" })
        );
        expect(next).toMatchObject({
            state: "merged",
            closedAt: AT,
            closedByLogin: "octo",
        });
    });

    it("clears the closure of a reopened pull request", () => {
        const next = applyPullRequestSnapshot(
            pullRequest({
                state: "closed",
                closedAt: AT,
                closedByLogin: "octo",
            }),
            snapshot()
        );
        expect(next).toMatchObject({
            state: "open",
            closedAt: null,
            closedByLogin: null,
        });
    });
});

describe("pullRequestSnapshotChanged", () => {
    it("is false for the same reading", () => {
        expect(pullRequestSnapshotChanged(pullRequest(), pullRequest())).toBe(
            false
        );
    });

    it.each([
        { draft: false },
        { title: "Other" },
        { headSha: "sha-2" },
        { commits: 4 },
        { mergeability: "behind" as const },
        { behindBy: 2 },
        { state: "merged" as const },
        { closedAt: AT },
        { closedByLogin: "octo" },
        {
            checks: [
                {
                    app: "ci",
                    name: "CI",
                    conclusion: "failure",
                    headSha: "sha-1",
                    at: AT,
                },
            ],
        },
    ])("is true when %o changes", (extra) => {
        expect(
            pullRequestSnapshotChanged(pullRequest(), pullRequest(extra))
        ).toBe(true);
    });
});

describe("applyPullRequestEvent synchronize", () => {
    it("resets the mergeability until the next check", () => {
        const next = applyPullRequestEvent(
            pullRequest({ mergeability: "behind", behindBy: 2 }),
            { kind: "synchronize", headSha: "sha-9", commits: 4, at: AT }
        );
        expect(next).toMatchObject({ mergeability: "unknown", behindBy: null });
    });
});

describe("pullRequestActionRefusal", () => {
    const passing = [
        {
            app: "ci",
            name: "CI",
            conclusion: "success",
            headSha: "sha-1",
            at: AT,
        },
    ];
    const open = (extra: Partial<CardPullRequest> = {}) =>
        pullRequest({ draft: false, checks: passing, ...extra });
    const refusal = (
        action: Parameters<typeof pullRequestActionRefusal>[0],
        pr: CardPullRequest | null,
        extra: {
            activeRunId?: string | null;
            conflictCommand?: string;
            requireChecks?: boolean;
        } = {}
    ) =>
        pullRequestActionRefusal(action, {
            pullRequest: pr,
            activeRunId: extra.activeRunId ?? null,
            conflictCommand: extra.conflictCommand,
            requireChecks: extra.requireChecks,
        });

    it("refuses every action without an open pull request", () => {
        expect(refusal("ready", null)).toBe("PULL_REQUEST_NOT_OPEN");
        expect(refusal("merge", open({ state: "merged" }))).toBe(
            "PULL_REQUEST_NOT_OPEN"
        );
    });

    it("refuses every action while a run is active", () => {
        for (const action of [
            "ready",
            "update_branch",
            "merge",
            "resolve_conflicts",
        ] as const) {
            expect(refusal(action, open(), { activeRunId: "r1" })).toBe(
                "CARD_RUN_ACTIVE"
            );
        }
    });

    it("allows marking ready", () => {
        expect(refusal("ready", pullRequest())).toBeNull();
    });

    it("update_branch needs a pull request behind the base and without conflict", () => {
        expect(refusal("update_branch", open())).toBe(
            "PULL_REQUEST_NOT_BEHIND"
        );
        expect(
            refusal("update_branch", open({ mergeability: "conflict" }))
        ).toBe("PULL_REQUEST_NOT_MERGEABLE");
        expect(
            refusal(
                "update_branch",
                open({ mergeability: "behind", behindBy: 2 })
            )
        ).toBeNull();
    });

    it("merge needs a ready, known and green pull request", () => {
        expect(refusal("merge", open())).toBeNull();
        expect(refusal("merge", open({ draft: true }))).toBe(
            "PULL_REQUEST_NOT_MERGEABLE"
        );
        for (const mergeability of [
            "conflict",
            "unknown",
            "blocked",
        ] as const) {
            expect(refusal("merge", open({ mergeability }))).toBe(
                "PULL_REQUEST_NOT_MERGEABLE"
            );
        }
        expect(refusal("merge", open({ checks: [] }))).toBe(
            "PULL_REQUEST_CHECKS_NOT_PASSING"
        );
        expect(refusal("merge", open({ mergeability: "behind" }))).toBeNull();
    });

    describe("merge with requireChecks", () => {
        const optional = { requireChecks: false };
        const check = (conclusion: string, headSha = "sha-1") => ({
            app: "ci",
            name: "CI",
            conclusion,
            headSha,
            at: AT,
        });

        it("keeps refusing an empty list without the option or with true", () => {
            expect(refusal("merge", open({ checks: [] }))).toBe(
                "PULL_REQUEST_CHECKS_NOT_PASSING"
            );
            expect(
                refusal("merge", open({ checks: [] }), { requireChecks: true })
            ).toBe("PULL_REQUEST_CHECKS_NOT_PASSING");
        });

        it("merges an empty list or green checks when false", () => {
            expect(refusal("merge", open({ checks: [] }), optional)).toBeNull();
            expect(refusal("merge", open(), optional)).toBeNull();
            expect(
                refusal(
                    "merge",
                    open({
                        checks: [check("failure", "old")],
                        mergeability: "behind",
                    }),
                    optional
                )
            ).toBeNull();
        });

        it("still refuses a running or failing check of the head", () => {
            for (const conclusion of ["in_progress", "failure"]) {
                expect(
                    refusal(
                        "merge",
                        open({ checks: [check(conclusion)] }),
                        optional
                    )
                ).toBe("PULL_REQUEST_CHECKS_NOT_PASSING");
            }
        });

        it("still refuses a draft or an unmergeable pull request", () => {
            expect(
                refusal("merge", open({ checks: [], draft: true }), optional)
            ).toBe("PULL_REQUEST_NOT_MERGEABLE");
            for (const mergeability of [
                "conflict",
                "unknown",
                "blocked",
            ] as const) {
                expect(
                    refusal(
                        "merge",
                        open({ checks: [], mergeability }),
                        optional
                    )
                ).toBe("PULL_REQUEST_NOT_MERGEABLE");
            }
        });

        it("does not change the other actions", () => {
            expect(
                refusal("update_branch", open({ checks: [] }), optional)
            ).toBe("PULL_REQUEST_NOT_BEHIND");
            expect(
                refusal("resolve_conflicts", open({ checks: [] }), optional)
            ).toBe("PULL_REQUEST_CONFLICT_COMMAND_MISSING");
        });
    });

    it("resolve_conflicts needs the command and a conflict", () => {
        expect(
            refusal("resolve_conflicts", open({ mergeability: "conflict" }))
        ).toBe("PULL_REQUEST_CONFLICT_COMMAND_MISSING");
        expect(
            refusal("resolve_conflicts", open(), {
                conflictCommand: "/resolve-conflicts",
            })
        ).toBe("PULL_REQUEST_NOT_IN_CONFLICT");
        expect(
            refusal("resolve_conflicts", open({ mergeability: "conflict" }), {
                conflictCommand: "/resolve-conflicts",
            })
        ).toBeNull();
    });
});

describe("autoConflictHead", () => {
    const input = (extra: Partial<CardPullRequest> = {}) => ({
        pullRequest: pullRequest({ mergeability: "conflict", ...extra }),
        activeRunId: null,
        conflictCommand: "/resolve-conflicts",
        enabled: true,
        now: new Date(AT),
    });

    it("names the conflicting head the board has not tried yet", () => {
        expect(autoConflictHead(input())).toBe("sha-1");
        expect(
            autoConflictHead(
                input({ headSha: "sha-2", conflictAttemptSha: "sha-1" })
            )
        ).toBe("sha-2");
    });

    it("stops at three automatic runs in 24 hours, counting only that window", () => {
        const HOUR_MS = 3_600_000;
        const DAY_MS = 86_400_000;
        const ago = (ms: number) => new Date(Date.parse(AT) - ms).toISOString();
        const three = Array.from(
            { length: MAX_AUTO_CONFLICT_RUNS },
            (_, index) => ago((index + 1) * HOUR_MS)
        );

        expect(autoConflictHead(input({ conflictRunsAt: three }))).toBeNull();
        expect(
            autoConflictHead(
                input({ conflictRunsAt: [...three.slice(1), ago(DAY_MS)] })
            )
        ).toBe("sha-1");
    });

    it("never tries one head twice", () => {
        expect(
            autoConflictHead(input({ conflictAttemptSha: "sha-1" }))
        ).toBeNull();
    });

    it("waits for a live run, and does nothing when off, without a command or without a conflict", () => {
        expect(autoConflictHead({ ...input(), activeRunId: "r1" })).toBeNull();
        expect(autoConflictHead({ ...input(), enabled: false })).toBeNull();
        expect(
            autoConflictHead({ ...input(), conflictCommand: undefined })
        ).toBeNull();
        expect(autoConflictHead(input({ mergeability: "behind" }))).toBeNull();
        expect(autoConflictHead(input({ state: "merged" }))).toBeNull();
    });
});

const check = (
    conclusion: string,
    headSha = "sha-1",
    app = "github-actions"
) => ({
    app,
    name: app,
    conclusion,
    headSha,
    at: AT,
});

describe("failedChecks and checksSettled", () => {
    it("keeps only fixable failures of the current head", () => {
        const checks = [
            check("failure"),
            check("cancelled", "sha-1", "other"),
            check("failure", "sha-0", "old"),
            check("success", "sha-1", "ok"),
        ];

        expect(failedChecks(checks, "sha-1").map((item) => item.app)).toEqual([
            "github-actions",
        ]);
    });

    it("settles only with a suite on the head and none running", () => {
        expect(checksSettled([], "sha-1")).toBe(false);
        expect(checksSettled([check("success", "sha-0")], "sha-1")).toBe(false);
        expect(
            checksSettled(
                [check("failure"), check("in_progress", "sha-1", "b")],
                "sha-1"
            )
        ).toBe(false);
        expect(
            checksSettled(
                [check("failure"), check("success", "sha-1", "b")],
                "sha-1"
            )
        ).toBe(true);
    });
});

describe("commit statuses as checks", () => {
    const status = (state: string, context = "Vercel – app") =>
        commitStatusCheck({
            context,
            state,
            description: "Rate limited",
            headSha: "sha-1",
            at: AT,
        });

    it("maps the four commit status states", () => {
        expect(status("success").conclusion).toBe("success");
        expect(status("failure").conclusion).toBe("failure");
        expect(status("error").conclusion).toBe("failure");
        expect(status("pending").conclusion).toBe("in_progress");
        expect(status("success")).toMatchObject({
            app: "Vercel – app",
            source: "status",
            description: "Rate limited",
        });
    });

    it("keeps a suite and a status of the same name apart", () => {
        const current = applyPullRequestEvent(
            pullRequest({
                checks: [check("success", "sha-1", "Vercel – app")],
            }),
            {
                kind: "commit_status",
                context: "Vercel – app",
                state: "failure",
                description: null,
                url: null,
                headSha: "sha-1",
                at: AT,
            }
        );

        expect(current.checks.map((item) => item.source ?? "suite")).toEqual([
            "suite",
            "status",
        ]);
    });

    it("replaces the previous status of the same context", () => {
        const first = applyPullRequestEvent(pullRequest(), {
            kind: "commit_status",
            context: "ci",
            state: "pending",
            description: null,
            url: null,
            headSha: "sha-1",
            at: AT,
        });
        const second = applyPullRequestEvent(first, {
            kind: "commit_status",
            context: "ci",
            state: "failure",
            description: null,
            url: null,
            headSha: "sha-1",
            at: AT,
        });

        expect(second.checks).toHaveLength(1);
        expect(second.checks[0].conclusion).toBe("failure");
    });

    it("lists a failing status as a failed check", () => {
        expect(failedChecks([status("failure")], "sha-1")).toHaveLength(1);
    });

    it("holds the trigger for a fresh pending status and drops it after 30 minutes", () => {
        const checks = [check("failure"), status("pending")];
        const fresh = new Date(Date.parse(AT) + MINUTE_MS);
        const stale = new Date(Date.parse(AT) + STALE_AFTER_MS);

        expect(checksSettled(checks, "sha-1", fresh)).toBe(false);
        expect(checksSettled(checks, "sha-1", stale)).toBe(true);
    });

    it("never drops a pending suite", () => {
        const stale = new Date(Date.parse(AT) + STALE_AFTER_MS);

        expect(checksSettled([check("in_progress")], "sha-1", stale)).toBe(
            false
        );
    });
});

describe("settleUnfixableChecks", () => {
    it("gives the attempt back and marks the head as escalated", () => {
        const current = settleUnfixableChecks(
            pullRequest({
                checksAttempts: 1,
                checksAttemptSha: "sha-1",
                checksRunsAt: [AT],
            })
        );

        expect(current.checksAttempts).toBe(0);
        expect(current.checksEscalatedSha).toBe("sha-1");
        expect(current.checksAttemptSha).toBe("sha-1");
        expect(current.checksRunsAt).toEqual([AT]);
    });

    it("never goes below zero", () => {
        expect(
            settleUnfixableChecks(pullRequest({ checksAttempts: 0 }))
                .checksAttempts
        ).toBe(0);
    });
});

describe("autoChecksDecision", () => {
    const input = (extra: Partial<CardPullRequest> = {}) => ({
        pullRequest: pullRequest({ checks: [check("failure")], ...extra }),
        activeRunId: null as string | null,
        command: "/fix-checks" as string | undefined,
        maxAttempts: 2,
        now: new Date(AT),
    });

    it("runs on a settled failing head that was not tried", () => {
        expect(autoChecksDecision(input())).toMatchObject({
            kind: "run",
            headSha: "sha-1",
        });
        expect(
            autoChecksDecision(
                input({
                    headSha: "sha-2",
                    checks: [check("timed_out", "sha-2")],
                    checksAttemptSha: "sha-1",
                })
            )
        ).toMatchObject({ kind: "run", headSha: "sha-2" });
    });

    it("does nothing without a command, with the limit at 0, or off the open pull request", () => {
        expect(
            autoChecksDecision({ ...input(), command: undefined })
        ).toBeNull();
        expect(autoChecksDecision({ ...input(), maxAttempts: 0 })).toBeNull();
        expect(autoChecksDecision(input({ state: "merged" }))).toBeNull();
        expect(autoChecksDecision(input({ headSha: null }))).toBeNull();
    });

    it("waits for a live run and gives a conflict priority", () => {
        expect(
            autoChecksDecision({ ...input(), activeRunId: "r1" })
        ).toBeNull();
        expect(
            autoChecksDecision(input({ mergeability: "conflict" }))
        ).toBeNull();
    });

    it("waits while a suite is still running or none arrived", () => {
        expect(
            autoChecksDecision(
                input({
                    checks: [
                        check("failure"),
                        check("in_progress", "sha-1", "b"),
                    ],
                })
            )
        ).toBeNull();
        expect(autoChecksDecision(input({ checks: [] }))).toBeNull();
    });

    it("ignores summaries that are not a fixable failure", () => {
        expect(
            autoChecksDecision(input({ checks: [check("success")] }))
        ).toBeNull();
        expect(
            autoChecksDecision(input({ checks: [check("cancelled")] }))
        ).toBeNull();
        expect(
            autoChecksDecision(input({ checks: [check("action_required")] }))
        ).toBeNull();
    });

    it("never repeats a head already tried or escalated", () => {
        expect(
            autoChecksDecision(input({ checksAttemptSha: "sha-1" }))
        ).toBeNull();
        expect(
            autoChecksDecision(input({ checksEscalatedSha: "sha-1" }))
        ).toBeNull();
    });

    it("escalates at the attempt limit", () => {
        expect(autoChecksDecision(input({ checksAttempts: 1 }))?.kind).toBe(
            "run"
        );
        expect(autoChecksDecision(input({ checksAttempts: 2 }))).toMatchObject({
            kind: "escalate",
            headSha: "sha-1",
        });
    });

    it("escalates at the daily fuse, counting only the last 24 hours", () => {
        const HOUR_MS = 3_600_000;
        const DAY_MS = 86_400_000;
        const ago = (ms: number) => new Date(Date.parse(AT) - ms).toISOString();
        const full = Array.from(
            { length: MAX_AUTO_CHECK_FIX_RUNS_PER_DAY },
            (_, index) => ago((index + 1) * HOUR_MS)
        );

        expect(autoChecksDecision(input({ checksRunsAt: full }))?.kind).toBe(
            "escalate"
        );
        expect(
            autoChecksDecision(
                input({ checksRunsAt: [...full.slice(1), ago(DAY_MS)] })
            )?.kind
        ).toBe("run");
    });
});

describe("personPushPatch", () => {
    const escalated = pullRequest({
        headSha: "sha-2",
        checksAttempts: 2,
        checksEscalatedSha: "sha-1",
    });

    it("resets the attempts and releases a card escalated on the old head", () => {
        expect(
            personPushPatch({
                state: "waiting_input",
                pendingAsk: null,
                pullRequest: escalated,
                previousHeadSha: "sha-1",
            })
        ).toEqual({
            pullRequest: { ...escalated, checksAttempts: 0 },
            state: "idle",
        });
    });

    it("keeps the state when the card was not escalated or waits for an answer", () => {
        expect(
            personPushPatch({
                state: "idle",
                pendingAsk: null,
                pullRequest: escalated,
                previousHeadSha: "sha-1",
            }).state
        ).toBeUndefined();
        expect(
            personPushPatch({
                state: "waiting_input",
                pendingAsk: { questions: [] },
                pullRequest: escalated,
                previousHeadSha: "sha-1",
            }).state
        ).toBeUndefined();
    });
});

describe("deploy previews", () => {
    const deployment = (
        extra: Partial<
            Extract<PullRequestEvent, { kind: "deployment_status" }>
        > = {}
    ): PullRequestEvent => ({
        kind: "deployment_status",
        environment: "Preview – app",
        state: "success",
        url: "https://app-preview.example.com/",
        deploymentId: 10,
        statusId: 100,
        headSha: "sha-1",
        at: AT,
        ...extra,
    });

    it("adds one item per environment and replaces the same one", () => {
        const first = applyPullRequestEvent(
            pullRequest(),
            deployment({ state: "pending" })
        );
        const second = applyPullRequestEvent(
            first,
            deployment({ statusId: 101 })
        );
        const other = applyPullRequestEvent(
            second,
            deployment({ environment: "Preview – api" })
        );
        expect(second.previews).toHaveLength(1);
        expect(second.previews?.[0]?.state).toBe("success");
        expect(other.previews).toHaveLength(2);
    });

    it("ignores a status older than the stored one", () => {
        const stored = applyPullRequestEvent(pullRequest(), deployment());
        const lateStatus = applyPullRequestEvent(
            stored,
            deployment({ state: "in_progress", statusId: 99 })
        );
        const oldDeployment = applyPullRequestEvent(
            stored,
            deployment({ state: "failure", deploymentId: 9, statusId: 500 })
        );
        expect(lateStatus.previews?.[0]?.state).toBe("success");
        expect(oldDeployment.previews?.[0]?.state).toBe("success");
    });

    it("keeps at most the newest environments", () => {
        let next = pullRequest();
        for (let index = 0; index < MAX_PULL_REQUEST_PREVIEWS + 2; index++) {
            next = applyPullRequestEvent(
                next,
                deployment({ environment: `env-${index}` })
            );
        }
        expect(next.previews).toHaveLength(MAX_PULL_REQUEST_PREVIEWS);
        expect(next.previews?.[0]?.environment).toBe("env-2");
    });

    it("clears previews on synchronize and keeps only the new head on a snapshot", () => {
        const stored = applyPullRequestEvent(pullRequest(), deployment());
        const pushed = applyPullRequestEvent(stored, {
            kind: "synchronize",
            headSha: "sha-2",
            commits: 4,
            at: AT,
        });
        expect(pushed.previews).toEqual([]);
        const snapshot: PullRequestSnapshot = {
            state: "open",
            draft: true,
            title: "Login",
            headSha: "sha-2",
            commits: 3,
            nodeId: null,
            mergeability: "clean",
            behindBy: 0,
            closedAt: null,
            closedByLogin: null,
            mergeCommitSha: null,
            checks: null,
        };
        expect(applyPullRequestSnapshot(stored, snapshot).previews).toEqual([]);
        expect(
            applyPullRequestSnapshot(stored, { ...snapshot, headSha: "sha-1" })
                .previews
        ).toHaveLength(1);
    });

    it("headPreviews filters by head and tolerates a missing field", () => {
        const stored = applyPullRequestEvent(pullRequest(), deployment());
        expect(headPreviews(stored.previews, "sha-1")).toHaveLength(1);
        expect(headPreviews(stored.previews, "sha-2")).toEqual([]);
        expect(headPreviews(stored.previews, null)).toEqual([]);
        expect(headPreviews(undefined, "sha-1")).toEqual([]);
    });

    it("safePreviewUrl accepts only http(s) of a sane length", () => {
        expect(safePreviewUrl("https://a.example.com")).toBe(
            "https://a.example.com/"
        );
        expect(safePreviewUrl("http://a.example.com/x")).toBe(
            "http://a.example.com/x"
        );
        for (const value of [
            "",
            null,
            undefined,
            "javascript:alert(1)",
            "data:text/html,x",
            "not a url",
            `https://a.example.com/${"x".repeat(MAX_PREVIEW_URL_LENGTH)}`,
        ]) {
            expect(safePreviewUrl(value)).toBeNull();
        }
    });

    it("previewSummary groups the six states", () => {
        expect(previewSummary("success")).toBe("success");
        expect(previewSummary("failure")).toBe("failure");
        expect(previewSummary("error")).toBe("failure");
        expect(previewSummary("pending")).toBe("pending");
        expect(previewSummary("queued")).toBe("pending");
        expect(previewSummary("in_progress")).toBe("pending");
    });
});

describe("base checks after a merge", () => {
    const MERGED_AT = "2026-11-27T10:00:00.000Z";
    const merged = (extra: Partial<CardPullRequest> = {}) =>
        pullRequest({
            state: "merged",
            closedAt: MERGED_AT,
            mergeCommitSha: "merge-1",
            ...extra,
        });
    const at = (offsetMs: number) => new Date(Date.parse(MERGED_AT) + offsetMs);
    const suite = (extra: Partial<BaseCheckSuite> = {}): BaseCheckSuite => ({
        id: 9,
        app: "github-actions",
        name: "GitHub Actions",
        conclusion: "failure",
        headSha: "merge-1",
        headBranch: "main",
        ...extra,
    });
    const url =
        "https://github.com/acme/app/commit/merge-1/checks?check_suite_id=9";

    it("watches only a merged card whose merge commit matches", () => {
        expect(baseChecksWatching(merged(), "merge-1", at(1))).toBe(true);
        expect(baseChecksWatching(merged(), "other", at(1))).toBe(false);
        expect(
            baseChecksWatching(
                merged({ mergeCommitSha: null }),
                "merge-1",
                at(1)
            )
        ).toBe(false);
        expect(
            baseChecksWatching(
                pullRequest({ mergeCommitSha: "merge-1" }),
                "merge-1",
                at(1)
            )
        ).toBe(false);
        expect(baseChecksWatching(null, "merge-1", at(1))).toBe(false);
    });

    it("stops watching after a day or after the first failure", () => {
        expect(
            baseChecksWatching(merged(), "merge-1", at(BASE_CHECKS_WATCH_MS))
        ).toBe(true);
        expect(
            baseChecksWatching(
                merged(),
                "merge-1",
                at(BASE_CHECKS_WATCH_MS + 1)
            )
        ).toBe(false);
        const failed = applyBaseCheckFailure(merged(), suite(), url, at(1));
        expect(failed).not.toBeNull();
        expect(baseChecksWatching(failed, "merge-1", at(2))).toBe(false);
    });

    it("records the failed suite", () => {
        expect(
            applyBaseCheckFailure(merged(), suite(), url, at(MINUTE_MS))
        ).toMatchObject({
            baseCheckFailure: {
                app: "github-actions",
                name: "GitHub Actions",
                conclusion: "failure",
                url,
                at: at(MINUTE_MS).toISOString(),
            },
        });
    });

    it.each(["success", "neutral", "skipped", "cancelled"])(
        "ignores a %s suite",
        (conclusion) => {
            expect(
                applyBaseCheckFailure(
                    merged(),
                    suite({ conclusion }),
                    url,
                    at(1)
                )
            ).toBeNull();
        }
    );

    it("ignores a failure outside the watch window", () => {
        expect(
            applyBaseCheckFailure(
                merged(),
                suite(),
                url,
                at(BASE_CHECKS_WATCH_MS + 1)
            )
        ).toBeNull();
    });
});

const MAX_LINK_LENGTH = 2048;

describe("check links", () => {
    it("keeps an https link, normalized", () => {
        expect(checkLinkOf("https://Vercel.com/acme/app?x=1")).toBe(
            "https://vercel.com/acme/app?x=1"
        );
    });

    it.each([
        ["http", "http://vercel.com/a"],
        ["javascript", "javascript:alert(1)"],
        ["data", "data:text/html,x"],
        ["relative", "/actions/runs/1"],
        ["empty", ""],
        ["not a string", true],
        ["credentials", "https://user:pass@vercel.com/a"],
        ["user only", "https://user@vercel.com/a"],
        ["too long", `https://vercel.com/${"a".repeat(MAX_LINK_LENGTH)}`],
    ])("refuses %s", (_name, value) => {
        expect(checkLinkOf(value)).toBeNull();
    });

    it("reads the host only from an acceptable link", () => {
        expect(checkLinkHost("https://vercel.com/acme")).toBe("vercel.com");
        expect(checkLinkHost("http://vercel.com/acme")).toBeNull();
        expect(checkLinkHost(null)).toBeNull();
        expect(checkLinkHost(undefined)).toBeNull();
    });

    it("exposes the failure conclusions", () => {
        expect(isFailureConclusion("timed_out")).toBe(true);
        expect(isFailureConclusion("success")).toBe(false);
    });

    const linked = (
        name: string,
        url: string | null | undefined,
        headSha = "sha-1"
    ) => ({
        app: `${name}-app`,
        name,
        conclusion: "failure",
        headSha,
        at: AT,
        ...(url === undefined ? {} : { url }),
    });

    it("finds the head check by name or app, ignoring case and spaces", () => {
        const checks = [linked("CI", "https://github.com/a/1")];

        expect(findCheckLink(checks, "sha-1", " ci ")).toBe(
            "https://github.com/a/1"
        );
        expect(findCheckLink(checks, "sha-1", "CI-APP")).toBe(
            "https://github.com/a/1"
        );
    });

    it("ignores an old head, a check without a link and a name that does not match", () => {
        const checks = [
            linked("old", "https://github.com/a/2", "sha-0"),
            linked("none", null),
            linked("unresolved", undefined),
        ];

        expect(findCheckLink(checks, "sha-1", "old")).toBeNull();
        expect(findCheckLink(checks, "sha-1", "none")).toBeNull();
        expect(findCheckLink(checks, "sha-1", "unresolved")).toBeNull();
        expect(findCheckLink(checks, "sha-1", "other")).toBeNull();
    });

    it("reads a status link as https or null", () => {
        const status = (url?: string | null) =>
            commitStatusCheck({
                context: "Vercel",
                state: "success",
                description: null,
                url,
                headSha: "sha-1",
                at: AT,
            });

        expect(status("https://vercel.com/a").url).toBe("https://vercel.com/a");
        expect(status("http://vercel.com/a").url).toBeNull();
        expect(status(undefined).url).toBeNull();
    });

    it("stores the link of a commit status event and none for a suite event", () => {
        const withStatus = applyPullRequestEvent(pullRequest(), {
            kind: "commit_status",
            context: "Vercel",
            state: "success",
            description: null,
            url: "https://vercel.com/a",
            headSha: "sha-1",
            at: AT,
        });
        const withSuite = applyPullRequestEvent(pullRequest(), {
            kind: "check_suite_completed",
            app: "ci",
            name: "CI",
            conclusion: "success",
            headSha: "sha-1",
            at: AT,
        });

        expect(withStatus.checks[0]?.url).toBe("https://vercel.com/a");
        expect(withSuite.checks[0]).not.toHaveProperty("url");
    });
});
