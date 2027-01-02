import type { CardLane } from "./boardLanes";
import type { CardDiscard } from "./cardDiscard";
import type { CardState } from "./cardState";
import {
    type CardCycleWork,
    isOnACycleBranch,
    workBaseOf,
} from "./cycleBranch";
import type { RunPerson } from "./run";

export const PULL_REQUEST_STATES = ["open", "merged", "closed"] as const;
export type PullRequestState = (typeof PULL_REQUEST_STATES)[number];

export const PULL_REQUEST_REVIEW_STATES = [
    "approved",
    "changes_requested",
    "commented",
] as const;
export type PullRequestReviewState =
    (typeof PULL_REQUEST_REVIEW_STATES)[number];

export type PullRequestChecksSummary = "pending" | "success" | "failure";

export const PULL_REQUEST_MERGEABILITIES = [
    "unknown",
    "clean",
    "behind",
    "conflict",
    "blocked",
] as const;
export type PullRequestMergeability =
    (typeof PULL_REQUEST_MERGEABILITIES)[number];

export const PULL_REQUEST_SYNC_INTERVAL_MS = 60_000;
export const PULL_REQUEST_SYNC_NOW_FLOOR_MS = 5000;
export const MAX_PULL_REQUEST_SYNCS_PER_READ = 5;

export const MAX_PULL_REQUEST_CHECKS = 20;
export const MAX_PULL_REQUEST_PREVIEWS = 5;
export const MAX_PREVIEW_URL_LENGTH = 2048;
export const MAX_PREVIEW_ENVIRONMENT_LENGTH = 100;
const STALE_PENDING_STATUS_MINUTES = 30;
const ONE_MINUTE_MS = 60_000;
export const STALE_PENDING_STATUS_MS =
    STALE_PENDING_STATUS_MINUTES * ONE_MINUTE_MS;
export const MAX_PULL_REQUEST_REVIEWS = 20;
const ONE_HOUR_MS = 3_600_000;

export type PullRequestCheckSource = "suite" | "status";

/** The latest check suite of one GitHub App, or the latest commit status of one context. */
export type PullRequestCheck = {
    app: string;
    name: string;
    conclusion: string;
    headSha: string;
    at: string;
    /** Absent reads as `suite`. */
    source?: PullRequestCheckSource;
    /** The commit status description; suites have none. */
    description?: string | null;
    /** Absent: not resolved yet. `null`: no known link. Always `https` when set. */
    url?: string | null;
};

export const PULL_REQUEST_PREVIEW_STATES = [
    "pending",
    "queued",
    "in_progress",
    "success",
    "failure",
    "error",
] as const;
export type PullRequestPreviewState =
    (typeof PULL_REQUEST_PREVIEW_STATES)[number];
export type PullRequestPreviewSummary = "pending" | "success" | "failure";

/** The latest deployment status of one environment for a head. */
export type PullRequestPreview = {
    environment: string;
    state: PullRequestPreviewState;
    url: string | null;
    deploymentId: number;
    statusId: number;
    headSha: string;
    at: string;
};

/** The review that counts for one person: the latest approval or change request, or a comment before any. */
export type PullRequestReview = {
    login: string;
    state: PullRequestReviewState;
    at: string;
    /** GitHub's review id; absent on reviews stored before it was kept. */
    reviewId?: number;
};

/** The first failed suite of the base branch on the commit a merge left there. */
export type BaseCheckFailure = {
    app: string;
    name: string;
    conclusion: string;
    url: string;
    at: string;
};

export type CardPullRequest = {
    number: number;
    url: string;
    title: string;
    draft: boolean;
    state: PullRequestState;
    headRef: string;
    baseRef: string;
    headSha: string | null;
    commits: number | null;
    openedAt: string;
    /** `false` when the board adopted a pull request that already existed for the branch. */
    openedByBoard: boolean;
    /** Whose executor runs the comment command. */
    dispatchAs: RunPerson;
    closedAt: string | null;
    closedByLogin: string | null;
    /** Global GraphQL id, needed to mark the pull request ready for review. */
    nodeId: string | null;
    mergeability: PullRequestMergeability;
    /** Commits of the base branch the head branch does not have yet. */
    behindBy: number | null;
    checks: PullRequestCheck[];
    reviews: PullRequestReview[];
    /** When the comment command started in the last hour, for the hourly limit. */
    commentRunsAt: string[];
    /** A comment that arrived while a run was live or above the limit. */
    unhandledCommentAt: string | null;
    /** The head the conflict command last ran on, by itself or by a person; the board never repeats one head. */
    conflictAttemptSha?: string | null;
    /** When the board ran the conflict command by itself, for its daily limit. */
    conflictRunsAt?: string[];
    /** The head the board last ran the checks command on; one attempt per head. */
    checksAttemptSha?: string | null;
    /** Automatic checks runs since a person last pushed. */
    checksAttempts?: number;
    /** When the board started the checks command, for its daily limit. */
    checksRunsAt?: string[];
    /** The head on which the board stopped trying and handed the card to a person. */
    checksEscalatedSha?: string | null;
    /** Deploy previews, one per environment; read through `headPreviews`. */
    previews?: PullRequestPreview[];
    /** The commit the merge left on the base; a squash makes it differ from the head. */
    mergeCommitSha?: string | null;
    /** The first failed suite of the base on the merge commit, within a day of the merge. */
    baseCheckFailure?: BaseCheckFailure | null;
};

/** A GitHub webhook already reduced to what changes on the card. */
export type PullRequestEvent =
    | {
          kind: "closed";
          merged: boolean;
          byLogin: string;
          mergeCommitSha: string | null;
          at: string;
      }
    | {
          kind: "reopened" | "ready_for_review" | "converted_to_draft";
          at: string;
      }
    | {
          kind: "synchronize";
          headSha: string;
          commits: number | null;
          at: string;
      }
    | { kind: "edited"; title: string; at: string }
    | {
          kind: "review_submitted";
          login: string;
          state: PullRequestReviewState;
          hasBody: boolean;
          reviewId: number;
          /** GitHub account id, which survives a login change. */
          authorId: string | null;
          byBot: boolean;
          at: string;
      }
    | { kind: "review_dismissed"; login: string; reviewId: number; at: string }
    | {
          kind: "check_suite_completed";
          app: string;
          name: string;
          conclusion: string;
          headSha: string;
          at: string;
      }
    | {
          kind: "commit_status";
          context: string;
          state: string;
          description: string | null;
          url: string | null;
          headSha: string;
          at: string;
      }
    | {
          kind: "deployment_status";
          environment: string;
          state: PullRequestPreviewState;
          url: string | null;
          deploymentId: number;
          statusId: number;
          headSha: string;
          at: string;
      }
    | { kind: "comment"; login: string; at: string };

type DeploymentStatusEvent = Extract<
    PullRequestEvent,
    { kind: "deployment_status" }
>;

const SUCCESS_CONCLUSIONS = new Set(["success", "neutral", "skipped"]);
const FAILURE_CONCLUSIONS = new Set([
    "failure",
    "timed_out",
    "cancelled",
    "action_required",
    "startup_failure",
]);

export function isFailureConclusion(conclusion: string): boolean {
    return FAILURE_CONCLUSIONS.has(conclusion);
}

const MAX_CHECK_URL_LENGTH = 2048;

/** Status and check links come from any integration with repository access, so only plain `https` is kept. */
export function checkLinkOf(value: unknown): string | null {
    if (typeof value !== "string" || value.length > MAX_CHECK_URL_LENGTH) {
        return null;
    }
    let url: URL;
    try {
        url = new URL(value);
    } catch {
        return null;
    }
    return url.protocol === "https:" &&
        url.username === "" &&
        url.password === ""
        ? url.href
        : null;
}

export function checkLinkHost(value: string | null | undefined): string | null {
    const link = checkLinkOf(value);
    return link === null ? null : new URL(link).host;
}

/** The link of the head check named `label` (by name or app, ignoring case), if one is resolved. */
export function findCheckLink(
    checks: PullRequestCheck[],
    headSha: string | null,
    label: string
): string | null {
    const wanted = label.trim().toLowerCase();
    const match = checks.find(
        (check) =>
            check.headSha === headSha &&
            typeof check.url === "string" &&
            (check.name.trim().toLowerCase() === wanted ||
                check.app.trim().toLowerCase() === wanted)
    );
    return match?.url ?? null;
}

/**
 * GitHub deliveries arrive out of order and repeat. A comment never outranks a decision that
 * arrives after it, however old that decision is.
 */
const isStaleReview = (
    stored: PullRequestReview,
    incoming: PullRequestReview
) =>
    stored.reviewId !== undefined &&
    (stored.reviewId === incoming.reviewId ||
        ((stored.state !== "commented" || incoming.state === "commented") &&
            Date.parse(incoming.at) < Date.parse(stored.at)));

function withReview(
    reviews: PullRequestReview[],
    review: PullRequestReview
): PullRequestReview[] {
    const previous = reviews.find((item) => item.login === review.login);
    // A plain comment does not take back an approval or a change request, as on GitHub.
    const keepsDecision =
        review.state === "commented" &&
        previous !== undefined &&
        previous.state !== "commented";
    if (previous && (keepsDecision || isStaleReview(previous, review))) {
        return reviews;
    }
    const others = reviews.filter((item) => item.login !== review.login);
    return [...others, review].slice(-MAX_PULL_REQUEST_REVIEWS);
}

const COMMIT_STATUS_CONCLUSION: Record<string, string> = {
    success: "success",
    failure: "failure",
    error: "failure",
    pending: "in_progress",
};

/** A commit status read as a check; `error` is a failure and `pending` is unfinished. */
export function commitStatusCheck(status: {
    context: string;
    state: string;
    description: string | null;
    url?: string | null;
    headSha: string;
    at: string;
}): PullRequestCheck {
    return {
        app: status.context,
        name: status.context,
        conclusion: COMMIT_STATUS_CONCLUSION[status.state] ?? "in_progress",
        headSha: status.headSha,
        at: status.at,
        source: "status",
        description: status.description,
        url: checkLinkOf(status.url),
    };
}

const checkKey = (check: PullRequestCheck) =>
    `${check.source ?? "suite"}:${check.app}`;

function withCheck(
    checks: PullRequestCheck[],
    check: PullRequestCheck
): PullRequestCheck[] {
    const others = checks.filter((item) => checkKey(item) !== checkKey(check));
    return [...others, check].slice(-MAX_PULL_REQUEST_CHECKS);
}

/** Only http(s) links of a sane length reach the screen; the value comes from a third party. */
export function safePreviewUrl(
    value: string | null | undefined
): string | null {
    if (!value || value.length > MAX_PREVIEW_URL_LENGTH) {
        return null;
    }
    try {
        const url = new URL(value);
        return url.protocol === "https:" || url.protocol === "http:"
            ? url.toString()
            : null;
    } catch {
        return null;
    }
}

export function previewSummary(
    state: PullRequestPreviewState
): PullRequestPreviewSummary {
    if (state === "success") {
        return "success";
    }
    return state === "failure" || state === "error" ? "failure" : "pending";
}

/** Only previews of the current head count: a push makes the older links stale. */
export function headPreviews(
    previews: PullRequestPreview[] | undefined,
    headSha: string | null
): PullRequestPreview[] {
    return headSha === null
        ? []
        : (previews ?? []).filter((preview) => preview.headSha === headSha);
}

const isOlderPreview = (
    stored: PullRequestPreview,
    event: { deploymentId: number; statusId: number }
) =>
    stored.deploymentId > event.deploymentId ||
    (stored.deploymentId === event.deploymentId &&
        stored.statusId > event.statusId);

function withPreview(
    previews: PullRequestPreview[],
    event: DeploymentStatusEvent
): PullRequestPreview[] {
    const stored = previews.find(
        (item) => item.environment === event.environment
    );
    // Deliveries arrive out of order; a late status must not undo a newer one.
    if (stored !== undefined && isOlderPreview(stored, event)) {
        return previews;
    }
    const others = previews.filter(
        (item) => item.environment !== event.environment
    );
    const { kind: _kind, ...preview } = event;
    return [...others, preview].slice(-MAX_PULL_REQUEST_PREVIEWS);
}

export function applyPullRequestEvent(
    pullRequest: CardPullRequest,
    event: PullRequestEvent
): CardPullRequest {
    switch (event.kind) {
        case "closed": {
            const state = event.merged ? "merged" : "closed";
            // The webhook of a merge made by the board names the App's bot; keep the person already recorded.
            if (pullRequest.state === state) {
                return event.mergeCommitSha && !pullRequest.mergeCommitSha
                    ? { ...pullRequest, mergeCommitSha: event.mergeCommitSha }
                    : pullRequest;
            }
            return {
                ...pullRequest,
                state,
                closedAt: event.at,
                closedByLogin: event.byLogin,
                mergeCommitSha: event.merged ? event.mergeCommitSha : null,
            };
        }
        case "reopened":
            return {
                ...pullRequest,
                state: "open",
                closedAt: null,
                closedByLogin: null,
            };
        case "ready_for_review":
            return { ...pullRequest, draft: false };
        case "converted_to_draft":
            return { ...pullRequest, draft: true };
        case "synchronize":
            return {
                ...pullRequest,
                headSha: event.headSha,
                commits: event.commits ?? pullRequest.commits,
                mergeability: "unknown",
                behindBy: null,
                checks: [],
                previews: [],
            };
        case "edited":
            return { ...pullRequest, title: event.title };
        case "review_submitted":
            return {
                ...pullRequest,
                reviews: withReview(pullRequest.reviews, {
                    login: event.login,
                    state: event.state,
                    at: event.at,
                    reviewId: event.reviewId,
                }),
            };
        case "review_dismissed":
            return {
                ...pullRequest,
                reviews: pullRequest.reviews.filter((review) =>
                    review.reviewId === undefined
                        ? review.login !== event.login
                        : review.reviewId !== event.reviewId
                ),
            };
        case "check_suite_completed":
            return {
                ...pullRequest,
                checks: withCheck(pullRequest.checks, {
                    app: event.app,
                    name: event.name,
                    conclusion: event.conclusion,
                    headSha: event.headSha,
                    at: event.at,
                }),
            };
        case "commit_status":
            return {
                ...pullRequest,
                checks: withCheck(pullRequest.checks, commitStatusCheck(event)),
            };
        case "deployment_status":
            return {
                ...pullRequest,
                previews: withPreview(pullRequest.previews ?? [], event),
            };
        default:
            return pullRequest;
    }
}

/** A comment, or a review that asks for something, calls the comment command. */
export function isPrCommentTrigger(event: PullRequestEvent): boolean {
    if (event.kind === "comment") {
        return true;
    }
    return (
        event.kind === "review_submitted" &&
        (event.state !== "approved" || event.hasBody)
    );
}

/**
 * Where a closed pull request takes its card. Only a card on the pull request stage moves: a
 * pull request closed earlier stays on the card as history while it runs other stages. A live
 * run finishes first: the card moves when that run completes, so a run never ends on a card
 * that already left its stage.
 */
/**
 * A task's pull request into a cycle branch delivers nothing: merging it, or closing it while the
 * cycle holds the task, leaves the card where it is.
 */
const targetsCycleBranch = (card: {
    cycleWork?: Pick<CardCycleWork, "state" | "branch"> | null;
    pullRequest: Pick<CardPullRequest, "state"> | null;
}): boolean =>
    isOnACycleBranch(card) ||
    (card.pullRequest?.state === "merged" && workBaseOf(card) !== null);

export function resolvePullRequestClosure(
    card: {
        lane: CardLane;
        stageKey: string | null;
        activeRunId: string | null;
        pullRequest: Pick<CardPullRequest, "state"> | null;
        discard?: Pick<CardDiscard, "pending"> | null;
        cycleWork?: Pick<CardCycleWork, "state" | "branch"> | null;
    },
    pullRequestStageKey: string | undefined
):
    | { lane: "done" | "tasks" }
    | { lane: "discarded"; recorded: boolean }
    | null {
    if (
        card.lane !== "stage" ||
        pullRequestStageKey === undefined ||
        card.stageKey !== pullRequestStageKey ||
        card.activeRunId !== null ||
        card.pullRequest === null ||
        targetsCycleBranch(card)
    ) {
        return null;
    }
    const discarding = card.discard?.pending === true;
    if (card.pullRequest.state === "merged") {
        return discarding
            ? { lane: "discarded", recorded: true }
            : { lane: "done" };
    }
    if (card.pullRequest.state === "closed") {
        return discarding
            ? { lane: "discarded", recorded: false }
            : { lane: "tasks" };
    }
    return null;
}

export function pruneCommentRuns(runsAt: string[], now: Date): string[] {
    const since = now.getTime() - ONE_HOUR_MS;
    return runsAt.filter((at) => Date.parse(at) > since);
}

export const MAX_AUTO_CONFLICT_RUNS = 3;
const AUTO_CONFLICT_WINDOW_MS = 86_400_000;

/** The automatic conflict runs inside the last 24 hours. */
export function pruneConflictRuns(runsAt: string[], now: Date): string[] {
    const since = now.getTime() - AUTO_CONFLICT_WINDOW_MS;
    return runsAt.filter((at) => Date.parse(at) > since);
}

export const MAX_AUTO_CHECK_FIX_RUNS_PER_DAY = 10;
const FIXABLE_CONCLUSIONS = new Set([
    "failure",
    "timed_out",
    "startup_failure",
]);

export const isFixableConclusion = (conclusion: string) =>
    FIXABLE_CONCLUSIONS.has(conclusion);

export const BASE_CHECKS_WATCH_MS = 86_400_000;

/** A finished check suite of the base branch, reduced to what the card needs. */
export type BaseCheckSuite = {
    id: number;
    app: string;
    name: string;
    conclusion: string;
    headSha: string;
    headBranch: string;
};

/** A merged card is watched until its first base failure or a day after the merge. */
export function baseChecksWatching(
    pullRequest: CardPullRequest | null,
    sha: string,
    now: Date
): boolean {
    if (
        pullRequest?.state !== "merged" ||
        pullRequest.mergeCommitSha !== sha ||
        pullRequest.baseCheckFailure ||
        !pullRequest.closedAt
    ) {
        return false;
    }
    return (
        now.getTime() - Date.parse(pullRequest.closedAt) <= BASE_CHECKS_WATCH_MS
    );
}

/** `null` when the card is not being watched or the suite did not fail in a way worth reporting. */
export function applyBaseCheckFailure(
    pullRequest: CardPullRequest,
    suite: BaseCheckSuite,
    url: string,
    now: Date
): CardPullRequest | null {
    if (
        !(
            isFixableConclusion(suite.conclusion) &&
            baseChecksWatching(pullRequest, suite.headSha, now)
        )
    ) {
        return null;
    }
    return {
        ...pullRequest,
        baseCheckFailure: {
            app: suite.app,
            name: suite.name,
            conclusion: suite.conclusion,
            url,
            at: now.toISOString(),
        },
    };
}
const UNFINISHED_CHECK = "in_progress";

/** Only suites of the current head count: a push makes the older results stale. */
export function headChecks(
    checks: PullRequestCheck[],
    headSha: string | null
): PullRequestCheck[] {
    return headSha === null
        ? checks
        : checks.filter((check) => check.headSha === headSha);
}

/** Suites of the current head that ended in a failure an agent can work on. */
export function failedChecks(
    checks: PullRequestCheck[],
    headSha: string | null
): PullRequestCheck[] {
    return headChecks(checks, headSha).filter((check) =>
        FIXABLE_CONCLUSIONS.has(check.conclusion)
    );
}

function isStalePendingStatus(check: PullRequestCheck, now: Date): boolean {
    return (
        check.source === "status" &&
        now.getTime() - Date.parse(check.at) > STALE_PENDING_STATUS_MS
    );
}

/**
 * Every check of the current head has ended, and there is at least one. A commit status stuck
 * in pending for over 30 minutes stops holding it back; suites always do.
 */
export function checksSettled(
    checks: PullRequestCheck[],
    headSha: string | null,
    now: Date = new Date()
): boolean {
    const current = headChecks(checks, headSha);
    return (
        current.length > 0 &&
        current.every(
            (check) =>
                check.conclusion !== UNFINISHED_CHECK ||
                isStalePendingStatus(check, now)
        )
    );
}

export type AutoChecksDecision =
    | { kind: "run"; headSha: string; failed: PullRequestCheck[] }
    | { kind: "escalate"; headSha: string; failed: PullRequestCheck[] };

/**
 * What the board does by itself when the checks of the head have failed, or `null` for nothing.
 * Each head gets one attempt; past `maxAttempts` since a person last pushed, or past the daily
 * fuse, the card goes to a person instead of running again.
 */
export function autoChecksDecision(input: {
    pullRequest: CardPullRequest | null;
    activeRunId: string | null;
    command: string | undefined;
    maxAttempts: number;
    now: Date;
}): AutoChecksDecision | null {
    const { pullRequest } = input;
    if (
        input.command === undefined ||
        input.maxAttempts <= 0 ||
        pullRequest === null ||
        pullRequest.state !== "open" ||
        pullRequest.headSha === null ||
        input.activeRunId !== null ||
        pullRequest.mergeability === "conflict" ||
        pullRequest.headSha === (pullRequest.checksAttemptSha ?? null) ||
        pullRequest.headSha === (pullRequest.checksEscalatedSha ?? null) ||
        !checksSettled(pullRequest.checks, pullRequest.headSha, input.now)
    ) {
        return null;
    }
    const failed = failedChecks(pullRequest.checks, pullRequest.headSha);
    if (failed.length === 0) {
        return null;
    }
    const exhausted =
        (pullRequest.checksAttempts ?? 0) >= input.maxAttempts ||
        pruneConflictRuns(pullRequest.checksRunsAt ?? [], input.now).length >=
            MAX_AUTO_CHECK_FIX_RUNS_PER_DAY;
    return {
        kind: exhausted ? "escalate" : "run",
        headSha: pullRequest.headSha,
        failed,
    };
}

/**
 * A checks run that found nothing to fix gives its attempt back and marks the head as handed to
 * a person; the head stays as attempted and the daily fuse still counts the run.
 */
export function settleUnfixableChecks(
    pullRequest: CardPullRequest
): CardPullRequest {
    return {
        ...pullRequest,
        checksAttempts: Math.max(0, (pullRequest.checksAttempts ?? 0) - 1),
        checksEscalatedSha: pullRequest.checksAttemptSha ?? pullRequest.headSha,
    };
}

/** What a push by a person changes: the attempts start over and an escalated card is released. */
export function personPushPatch(card: {
    state: CardState;
    pendingAsk: unknown;
    pullRequest: CardPullRequest;
    previousHeadSha: string | null;
}): { pullRequest: CardPullRequest; state?: "idle" } {
    const { pullRequest } = card;
    const escalated =
        card.state === "waiting_input" &&
        card.pendingAsk === null &&
        card.previousHeadSha !== null &&
        pullRequest.checksEscalatedSha === card.previousHeadSha &&
        pullRequest.headSha !== card.previousHeadSha;
    return {
        pullRequest: { ...pullRequest, checksAttempts: 0 },
        ...(escalated ? { state: "idle" as const } : {}),
    };
}

export function canRunPrComment(
    runsAt: string[],
    now: Date,
    limit: number
): boolean {
    return limit > 0 && pruneCommentRuns(runsAt, now).length < limit;
}

export function summarizeChecks(
    checks: PullRequestCheck[],
    headSha: string | null
): PullRequestChecksSummary {
    const current = headChecks(checks, headSha);
    if (current.some((check) => FAILURE_CONCLUSIONS.has(check.conclusion))) {
        return "failure";
    }
    if (
        current.length > 0 &&
        current.every((check) => SUCCESS_CONCLUSIONS.has(check.conclusion))
    ) {
        return "success";
    }
    return "pending";
}

export function summarizeReviews(
    reviews: PullRequestReview[]
): PullRequestReviewState | null {
    if (reviews.some((review) => review.state === "changes_requested")) {
        return "changes_requested";
    }
    if (reviews.some((review) => review.state === "approved")) {
        return "approved";
    }
    return reviews.length > 0 ? "commented" : null;
}

/** What a fresh read of the pull request on GitHub says, already reduced to the card fields. */
export type PullRequestSnapshot = {
    state: PullRequestState;
    draft: boolean;
    title: string;
    headSha: string;
    commits: number | null;
    /** `null` when GitHub did not send it, which keeps the stored one. */
    nodeId: string | null;
    mergeability: PullRequestMergeability;
    behindBy: number | null;
    closedAt: string | null;
    closedByLogin: string | null;
    /** `null` when GitHub did not send it, which keeps the stored one. */
    mergeCommitSha: string | null;
    /** `null` when the suites were not read, which keeps the stored ones. */
    checks: PullRequestCheck[] | null;
};

/**
 * GitHub only reports `behind` when branch protection requires an up to date branch, so the
 * commit count from the compare endpoint is what tells the common case.
 */
export function resolveMergeability(input: {
    mergeable: boolean | null | undefined;
    mergeableState: string | null | undefined;
    behindBy: number | null;
}): PullRequestMergeability {
    const { mergeable, mergeableState, behindBy } = input;
    if (mergeable === false || mergeableState === "dirty") {
        return "conflict";
    }
    if (
        mergeable === null ||
        mergeable === undefined ||
        mergeableState === "unknown"
    ) {
        return "unknown";
    }
    if ((behindBy ?? 0) > 0 || mergeableState === "behind") {
        return "behind";
    }
    if (mergeableState === "blocked") {
        return "blocked";
    }
    return "clean";
}

function checksAfterSnapshot(
    pullRequest: CardPullRequest,
    snapshot: PullRequestSnapshot
): PullRequestCheck[] {
    if (snapshot.checks !== null) {
        return snapshot.checks.slice(-MAX_PULL_REQUEST_CHECKS);
    }
    return snapshot.headSha === pullRequest.headSha ? pullRequest.checks : [];
}

export function applyPullRequestSnapshot(
    pullRequest: CardPullRequest,
    snapshot: PullRequestSnapshot
): CardPullRequest {
    const checks = checksAfterSnapshot(pullRequest, snapshot);
    const open = snapshot.state === "open";
    return {
        ...pullRequest,
        state: snapshot.state,
        draft: snapshot.draft,
        title: snapshot.title,
        headSha: snapshot.headSha,
        commits: snapshot.commits ?? pullRequest.commits,
        nodeId: snapshot.nodeId ?? pullRequest.nodeId,
        mergeability: snapshot.mergeability,
        behindBy: snapshot.behindBy,
        closedAt: open ? null : (snapshot.closedAt ?? pullRequest.closedAt),
        closedByLogin: open
            ? null
            : (snapshot.closedByLogin ?? pullRequest.closedByLogin),
        mergeCommitSha: open
            ? null
            : (snapshot.mergeCommitSha ?? pullRequest.mergeCommitSha ?? null),
        checks,
        previews: headPreviews(pullRequest.previews, snapshot.headSha),
    };
}

/** `false` when nothing the screen shows moved; the automatic check then writes nothing on the card. */
export function pullRequestSnapshotChanged(
    before: CardPullRequest | null,
    after: CardPullRequest | null
): boolean {
    if (before === null || after === null) {
        return before !== after;
    }
    return (
        before.state !== after.state ||
        before.draft !== after.draft ||
        before.title !== after.title ||
        before.headSha !== after.headSha ||
        before.commits !== after.commits ||
        before.mergeability !== after.mergeability ||
        before.behindBy !== after.behindBy ||
        before.closedAt !== after.closedAt ||
        before.closedByLogin !== after.closedByLogin ||
        (before.mergeCommitSha ?? null) !== (after.mergeCommitSha ?? null) ||
        JSON.stringify(before.checks) !== JSON.stringify(after.checks)
    );
}

export const PULL_REQUEST_ACTIONS = [
    "ready",
    "update_branch",
    "merge",
    "resolve_conflicts",
] as const;
export type PullRequestAction = (typeof PULL_REQUEST_ACTIONS)[number];

export type PullRequestActionTarget = Pick<
    CardPullRequest,
    "state" | "draft" | "mergeability" | "behindBy" | "checks" | "headSha"
>;

function updateBranchRefusal(
    pullRequest: PullRequestActionTarget
): string | null {
    if (pullRequest.mergeability === "conflict") {
        return "PULL_REQUEST_NOT_MERGEABLE";
    }
    const behind =
        pullRequest.mergeability === "behind" ||
        (pullRequest.behindBy ?? 0) > 0;
    return behind ? null : "PULL_REQUEST_NOT_BEHIND";
}

const UNMERGEABLE: readonly PullRequestMergeability[] = [
    "conflict",
    "unknown",
    "blocked",
];

function mergeRefusal(
    pullRequest: PullRequestActionTarget,
    requireChecks: boolean
): string | null {
    if (pullRequest.draft || UNMERGEABLE.includes(pullRequest.mergeability)) {
        return "PULL_REQUEST_NOT_MERGEABLE";
    }
    if (
        !requireChecks &&
        headChecks(pullRequest.checks, pullRequest.headSha).length === 0
    ) {
        return null;
    }
    return summarizeChecks(pullRequest.checks, pullRequest.headSha) ===
        "success"
        ? null
        : "PULL_REQUEST_CHECKS_NOT_PASSING";
}

function resolveConflictsRefusal(
    pullRequest: PullRequestActionTarget,
    conflictCommand: string | undefined
): string | null {
    if (conflictCommand === undefined) {
        return "PULL_REQUEST_CONFLICT_COMMAND_MISSING";
    }
    return pullRequest.mergeability === "conflict"
        ? null
        : "PULL_REQUEST_NOT_IN_CONFLICT";
}

/** The `error.code` that refuses the action on this pull request, or `null` when it may run. */
export function pullRequestActionRefusal(
    action: PullRequestAction,
    input: {
        pullRequest: PullRequestActionTarget | null;
        activeRunId: string | null;
        conflictCommand: string | undefined;
        /** `false` when the pull request stage sets `requireChecks: false`; absent means `true`. */
        requireChecks?: boolean;
    }
): string | null {
    const { pullRequest, activeRunId, conflictCommand } = input;
    if (pullRequest === null || pullRequest.state !== "open") {
        return "PULL_REQUEST_NOT_OPEN";
    }
    if (activeRunId !== null) {
        return "CARD_RUN_ACTIVE";
    }
    switch (action) {
        case "update_branch":
            return updateBranchRefusal(pullRequest);
        case "merge":
            return mergeRefusal(pullRequest, input.requireChecks ?? true);
        case "resolve_conflicts":
            return resolveConflictsRefusal(pullRequest, conflictCommand);
        default:
            return null;
    }
}

/**
 * The head the board should run the conflict command on by itself, or `null`. Each head gets one
 * attempt: a run that could not resolve the conflict leaves the head as it was, and trying it
 * again would only repeat the same failure. A run whose push still conflicts gets a new head, so
 * at most `MAX_AUTO_CONFLICT_RUNS` start in 24 hours; past that a person decides.
 */
export function autoConflictHead(input: {
    pullRequest: CardPullRequest | null;
    activeRunId: string | null;
    conflictCommand: string | undefined;
    enabled: boolean;
    now: Date;
}): string | null {
    const { pullRequest } = input;
    if (
        !input.enabled ||
        pullRequest === null ||
        pullRequest.headSha === null ||
        pullRequest.headSha === (pullRequest.conflictAttemptSha ?? null) ||
        pruneConflictRuns(pullRequest.conflictRunsAt ?? [], input.now).length >=
            MAX_AUTO_CONFLICT_RUNS
    ) {
        return null;
    }
    const refusal = pullRequestActionRefusal("resolve_conflicts", {
        pullRequest,
        activeRunId: input.activeRunId,
        conflictCommand: input.conflictCommand,
    });
    return refusal === null ? pullRequest.headSha : null;
}
