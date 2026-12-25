import {
    applyPullRequestEvent,
    type BaseCheckSuite,
    isPrCommentTrigger,
    MAX_PREVIEW_ENVIRONMENT_LENGTH,
    PULL_REQUEST_PREVIEW_STATES,
    PULL_REQUEST_REVIEW_STATES,
    type PullRequestEvent,
    type PullRequestReviewState,
    personPushPatch,
    safePreviewUrl,
} from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { logEvent } from "@repo/shared/utils/helpers/log";
import { boardIdForRepository } from "@/(shared)/lib/board-import";
import { onPullRequestComment } from "@/(shared)/lib/orchestrator/orchestrator";
import { boardRepository } from "@/(shared)/repositories/board.repository";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import {
    checkSuiteEventSchema,
    deploymentStatusEventSchema,
    issueCommentEventSchema,
    pullRequestEventSchema,
    pullRequestReviewEventSchema,
    statusEventSchema,
} from "@/(shared)/validation/github-webhook.schema";
import { applyToRepoSetup } from "../repo-setup/setup-webhook";
import { applyDeliveryRevertEvent } from "./delivery-revert-state";
import { recordBaseCheckSuite } from "./pull-request-base-checks";
import { fixChecksAutomatically } from "./pull-request-checks";
import { recordPullRequestClosed } from "./pull-request-closure";
import { recordPullRequestReview } from "./pull-request-reviews";

export const PULL_REQUEST_WEBHOOK_EVENTS = [
    "pull_request",
    "pull_request_review",
    "issue_comment",
    "check_suite",
    "status",
    "deployment_status",
] as const;

export const isPullRequestWebhook = (event: string): boolean =>
    (PULL_REQUEST_WEBHOOK_EVENTS as readonly string[]).includes(event);

/**
 * A webhook reduced to the cards it touches; one check suite can cover several pull requests.
 * A commit status carries no pull request number, so `headSha` finds the cards instead.
 */
export type ParsedPullRequestWebhook = {
    repositoryFullName: string;
    installationId: number | null;
    numbers: number[];
    headSha?: string;
    event: PullRequestEvent;
};

/** A suite finished on a commit no pull request owns: the base branch after a merge. */
export type ParsedBaseCheckSuite = {
    kind: "base";
    repositoryFullName: string;
    installationId: number | null;
    suite: BaseCheckSuite;
};

const PULL_REQUEST_ACTIONS = new Set([
    "closed",
    "reopened",
    "synchronize",
    "edited",
    "ready_for_review",
    "converted_to_draft",
]);

const BOT_LOGIN_SUFFIX = "[bot]";

const asReviewState = (state: string): PullRequestReviewState | null => {
    const lowered = state.toLowerCase() as PullRequestReviewState;
    return PULL_REQUEST_REVIEW_STATES.includes(lowered) ? lowered : null;
};

function parsePullRequest(
    payload: unknown,
    at: string
): ParsedPullRequestWebhook | null | "invalid" {
    const parsed = pullRequestEventSchema.safeParse(payload);
    if (!parsed.success) {
        return "invalid";
    }
    const { action, pull_request: pr, repository, installation } = parsed.data;
    if (!PULL_REQUEST_ACTIONS.has(action)) {
        return null;
    }
    let event: PullRequestEvent;
    switch (action) {
        case "closed":
            event = {
                kind: "closed",
                merged: pr.merged === true,
                byLogin:
                    pr.merged === true && pr.merged_by
                        ? pr.merged_by.login
                        : parsed.data.sender.login,
                mergeCommitSha: pr.merge_commit_sha ?? null,
                at,
            };
            break;
        case "synchronize":
            event = {
                kind: "synchronize",
                headSha: pr.head.sha,
                commits: pr.commits ?? null,
                at,
            };
            break;
        case "edited":
            event = { kind: "edited", title: pr.title, at };
            break;
        default:
            event = {
                kind: action as
                    | "reopened"
                    | "ready_for_review"
                    | "converted_to_draft",
                at,
            };
    }
    return {
        repositoryFullName: repository.full_name,
        installationId: installation?.id ?? null,
        numbers: [pr.number],
        event,
    };
}

function parseReview(
    payload: unknown,
    at: string
): ParsedPullRequestWebhook | null | "invalid" {
    const parsed = pullRequestReviewEventSchema.safeParse(payload);
    if (!parsed.success) {
        return "invalid";
    }
    const { action, review, pull_request: pr } = parsed.data;
    const base = {
        repositoryFullName: parsed.data.repository.full_name,
        installationId: parsed.data.installation?.id ?? null,
        numbers: [pr.number],
    };
    if (action === "dismissed") {
        return {
            ...base,
            event: {
                kind: "review_dismissed",
                login: review.user.login,
                reviewId: review.id,
                at,
            },
        };
    }
    const state = asReviewState(review.state);
    if (action !== "submitted" || state === null) {
        return null;
    }
    return {
        ...base,
        event: {
            kind: "review_submitted",
            login: review.user.login,
            state,
            hasBody: (review.body ?? "").trim().length > 0,
            reviewId: review.id,
            authorId: review.user.id == null ? null : String(review.user.id),
            byBot:
                review.user.type === "Bot" ||
                review.user.login.endsWith(BOT_LOGIN_SUFFIX),
            at: review.submitted_at
                ? new Date(review.submitted_at).toISOString()
                : at,
        },
    };
}

function parseIssueComment(
    payload: unknown,
    at: string
): ParsedPullRequestWebhook | null | "invalid" {
    const parsed = issueCommentEventSchema.safeParse(payload);
    if (!parsed.success) {
        return "invalid";
    }
    const { action, issue, comment } = parsed.data;
    // Issues and pull requests share comments; only a pull request carries `pull_request`.
    if (action !== "created" || issue.pull_request == null) {
        return null;
    }
    return {
        repositoryFullName: parsed.data.repository.full_name,
        installationId: parsed.data.installation?.id ?? null,
        numbers: [issue.number],
        event: { kind: "comment", login: comment.user.login, at },
    };
}

function parseCheckSuite(
    payload: unknown,
    at: string
): ParsedPullRequestWebhook | ParsedBaseCheckSuite | null | "invalid" {
    const parsed = checkSuiteEventSchema.safeParse(payload);
    if (!parsed.success) {
        return "invalid";
    }
    const suite = parsed.data.check_suite;
    if (parsed.data.action !== "completed" || !suite.conclusion) {
        return null;
    }
    if (suite.pull_requests.length === 0) {
        return suite.head_branch
            ? {
                  kind: "base",
                  repositoryFullName: parsed.data.repository.full_name,
                  installationId: parsed.data.installation?.id ?? null,
                  suite: {
                      id: suite.id,
                      app: suite.app.slug,
                      name: suite.app.name ?? suite.app.slug,
                      conclusion: suite.conclusion,
                      headSha: suite.head_sha,
                      headBranch: suite.head_branch,
                  },
              }
            : null;
    }
    return {
        repositoryFullName: parsed.data.repository.full_name,
        installationId: parsed.data.installation?.id ?? null,
        numbers: suite.pull_requests.map((pr) => pr.number),
        event: {
            kind: "check_suite_completed",
            app: suite.app.slug,
            name: suite.app.name ?? suite.app.slug,
            conclusion: suite.conclusion,
            headSha: suite.head_sha,
            at,
        },
    };
}

function parseStatus(
    payload: unknown,
    at: string
): ParsedPullRequestWebhook | "invalid" {
    const parsed = statusEventSchema.safeParse(payload);
    if (!parsed.success) {
        return "invalid";
    }
    const status = parsed.data;
    return {
        repositoryFullName: status.repository.full_name,
        installationId: status.installation?.id ?? null,
        numbers: [],
        headSha: status.sha,
        event: {
            kind: "commit_status",
            context: status.context,
            state: status.state,
            description: status.description ?? null,
            url: status.target_url ?? null,
            headSha: status.sha,
            at,
        },
    };
}

function parseDeploymentStatus(
    payload: unknown,
    at: string
): ParsedPullRequestWebhook | null | "invalid" {
    const parsed = deploymentStatusEventSchema.safeParse(payload);
    if (!parsed.success) {
        return "invalid";
    }
    const { deployment_status: status, deployment } = parsed.data;
    // GitHub marks a deployment `inactive` whenever any other ref deploys to the same
    // environment name, so it does not mean this preview went away; a push or a newer
    // deployment of the environment is what replaces it.
    const state = PULL_REQUEST_PREVIEW_STATES.find(
        (item) => item === status.state
    );
    if (state === undefined) {
        return null;
    }
    return {
        repositoryFullName: parsed.data.repository.full_name,
        installationId: parsed.data.installation?.id ?? null,
        numbers: [],
        headSha: deployment.sha,
        event: {
            kind: "deployment_status",
            environment: deployment.environment.slice(
                0,
                MAX_PREVIEW_ENVIRONMENT_LENGTH
            ),
            state,
            url:
                safePreviewUrl(status.environment_url) ??
                safePreviewUrl(status.target_url),
            deploymentId: deployment.id,
            statusId: status.id,
            headSha: deployment.sha,
            at,
        },
    };
}

/**
 * `null` when the event does not concern a card (an action the board ignores, a comment on
 * an issue, a suite with neither pull requests nor a branch); `"invalid"` when the payload is not the shape
 * GitHub documents.
 */
export function parsePullRequestWebhook(
    event: string,
    payload: unknown,
    now: Date
): ParsedPullRequestWebhook | ParsedBaseCheckSuite | null | "invalid" {
    const at = now.toISOString();
    switch (event) {
        case "pull_request":
            return parsePullRequest(payload, at);
        case "pull_request_review":
            return parseReview(payload, at);
        case "issue_comment":
            return parseIssueComment(payload, at);
        case "check_suite":
            return parseCheckSuite(payload, at);
        case "status":
            return parseStatus(payload, at);
        case "deployment_status":
            return parseDeploymentStatus(payload, at);
        default:
            return null;
    }
}

export type PullRequestWebhookResult =
    | { ok: true; handled: boolean }
    | { ok: false; code: string; status: number };

async function applyToCard(
    board: NonNullable<Awaited<ReturnType<typeof boardRepository.findById>>>,
    number: number,
    event: PullRequestEvent,
    now: Date
): Promise<boolean> {
    const match = await cardRepository.findByPullRequest(board.id, number);
    if (match === null) {
        return false;
    }
    const { card } = match;
    if (match.target === "revert") {
        return await applyDeliveryRevertEvent(card, number, event);
    }
    let wasOpen = false;
    const updated = await cardRepository.updatePullRequest(
        card.id,
        (stored) => {
            if (stored.pullRequest?.number !== number) {
                return null;
            }
            wasOpen = stored.pullRequest.state === "open";
            const next = applyPullRequestEvent(stored.pullRequest, event);
            if (event.kind !== "synchronize" || stored.activeRunId !== null) {
                return { pullRequest: next };
            }
            return personPushPatch({
                state: stored.state,
                pendingAsk: stored.pendingAsk,
                pullRequest: next,
                previousHeadSha: stored.pullRequest.headSha,
            });
        }
    );
    if (updated === null) {
        return false;
    }
    if (event.kind === "review_submitted") {
        await recordPullRequestReview(board, updated, event);
    }
    if (event.kind === "closed") {
        await recordPullRequestClosed(board, updated, {
            number,
            merged: event.merged,
            byLogin: event.byLogin,
            wasOpen,
        });
    } else if (isPrCommentTrigger(event)) {
        await onPullRequestComment(board, card.id, now);
    } else if (
        event.kind === "check_suite_completed" ||
        event.kind === "commit_status"
    ) {
        await fixChecksAutomatically(board, updated, now);
    }
    return true;
}

async function openPullRequestNumbersAt(
    boardId: string,
    headSha: string
): Promise<number[]> {
    const cards = await cardRepository.listByBoard(boardId);
    return cards
        .flatMap(({ pullRequest, deliveryRevert }) => [
            pullRequest,
            deliveryRevert?.pullRequest,
        ])
        .flatMap((pullRequest) =>
            pullRequest?.state === "open" && pullRequest.headSha === headSha
                ? [pullRequest.number]
                : []
        );
}

/**
 * Applies a pull request webhook to the card whose pull request it is. The board is found
 * by repository and must belong to the installation that sent the event; the card, by the
 * pull request number among that board's cards, never by a number alone.
 */
export async function handlePullRequestWebhook(
    event: string,
    payload: unknown,
    context: { delivery: string | null; now?: Date }
): Promise<PullRequestWebhookResult> {
    const now = context.now ?? new Date();
    const parsed = parsePullRequestWebhook(event, payload, now);
    if (parsed === "invalid") {
        return {
            ok: false,
            code: "GITHUB_WEBHOOK_PAYLOAD_INVALID",
            status: HTTP_STATUS.BAD_REQUEST,
        };
    }
    if (parsed === null) {
        return { ok: true, handled: false };
    }
    try {
        const board = await boardRepository.findById(
            boardIdForRepository(parsed.repositoryFullName)
        );
        if (board === null) {
            return {
                ok: true,
                handled: await applyToRepoSetup(parsed, now),
            };
        }
        if (
            parsed.installationId === null ||
            board.repository.installationId !== parsed.installationId
        ) {
            return { ok: true, handled: false };
        }
        if ("kind" in parsed) {
            return {
                ok: true,
                handled: await recordBaseCheckSuite(board, parsed, now),
            };
        }
        const numbers =
            parsed.headSha === undefined
                ? parsed.numbers
                : await openPullRequestNumbersAt(board.id, parsed.headSha);
        let handled = false;
        for (const number of numbers) {
            handled =
                (await applyToCard(board, number, parsed.event, now)) ||
                handled;
        }
        return { ok: true, handled };
    } catch {
        logEvent("github", "webhook-processing-failed", {
            event,
            delivery: context.delivery,
        });
        return {
            ok: false,
            code: "GITHUB_WEBHOOK_PROCESSING_FAILED",
            status: HTTP_STATUS.SERVICE_UNAVAILABLE,
        };
    }
}
