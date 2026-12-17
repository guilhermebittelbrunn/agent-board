import { PULL_REQUEST_SYNC_INTERVAL_MS } from "@repo/kanban-contract";
import type { BoardDTO } from "@repo/sdk/src/types";
import { logEvent } from "@repo/shared/utils/helpers/log";
import { getGithubClient } from "@/(shared)/lib/github/github-client";
import {
    GithubApiError,
    githubErrorCode,
} from "@/(shared)/lib/github/github-errors";
import {
    boardUrlOf,
    fitPullRequestBody,
    openOrAdopt,
} from "@/(shared)/lib/pull-request/pull-request-open";
import type { BacklogAuditRecord } from "@/(shared)/mappers/backlog-audit.mapper";
import { backlogAuditRepository } from "@/(shared)/repositories/backlog-audit.repository";
import type { BacklogAuditRunResult } from "@/(shared)/repositories/run.repository";

type Board = Pick<BoardDTO, "id" | "config" | "repository">;

export const auditPullRequestTitle = (now: Date): string =>
    `docs(specs): audit the backlog (${now.toISOString().slice(0, 10)})`;

export function auditPullRequestBody(
    summary: string | null,
    boardId: string
): string {
    const boardUrl = boardUrlOf(boardId);
    const footer = boardUrl === null ? "" : `\n\n---\n\nBoard: ${boardUrl}`;
    return fitPullRequestBody(summary?.trim() ?? "", footer);
}

const failureCode = (error: unknown): string =>
    error instanceof GithubApiError
        ? githubErrorCode(error).code
        : "GITHUB_UNAVAILABLE";

/**
 * Opens, or adopts, the pull request of the audit branch. GitHub answers 422 when the branch
 * has no commits over the base or does not exist: the session pushed nothing, so there was
 * nothing to archive and the audit ends without a pull request.
 */
export async function openAuditPullRequest(
    board: Board,
    audit: Pick<BacklogAuditRecord, "branch">,
    summary: string | null,
    now: Date
): Promise<BacklogAuditRunResult> {
    const client = getGithubClient();
    if (client === null) {
        return {
            status: "failed",
            pullRequest: null,
            pullRequestError: "GITHUB_APP_NOT_CONFIGURED",
        };
    }
    try {
        const opened = await openOrAdopt(client, board.repository, {
            head: audit.branch,
            base: board.config.baseBranch,
            title: auditPullRequestTitle(now),
            body: auditPullRequestBody(summary, board.id),
            draft: false,
        });
        return {
            status: "pr_open",
            pullRequest: {
                number: opened.pullRequest.number,
                url: opened.pullRequest.url,
                state: "open",
                openedByBoard: opened.openedByBoard,
            },
            pullRequestError: null,
        };
    } catch (error) {
        if (error instanceof GithubApiError && error.kind === "unprocessable") {
            return {
                status: "finished",
                pullRequest: null,
                pullRequestError: null,
            };
        }
        const code = failureCode(error);
        logEvent("github", "backlog-audit-pull-request-failed", {
            boardId: board.id,
            code,
        });
        return { status: "failed", pullRequest: null, pullRequestError: code };
    }
}

/**
 * Reads the pull request of an audit that is waiting on it, at most once a minute, and frees the
 * board's lock once GitHub says it was merged or closed. A GitHub failure leaves the audit as it was.
 */
export async function refreshAuditPullRequest(
    board: Board,
    audit: BacklogAuditRecord,
    now: Date
): Promise<BacklogAuditRecord> {
    const { pullRequest, pullRequestCheckedAt } = audit;
    if (audit.status !== "pr_open" || pullRequest === null) {
        return audit;
    }
    if (
        pullRequestCheckedAt !== null &&
        now.getTime() - new Date(pullRequestCheckedAt).getTime() <
            PULL_REQUEST_SYNC_INTERVAL_MS
    ) {
        return audit;
    }
    const client = getGithubClient();
    if (client === null) {
        return audit;
    }
    try {
        const current = await client.getPullRequest(
            board.repository,
            pullRequest.number
        );
        const next = { ...pullRequest, state: current.state };
        const status = current.state === "open" ? "pr_open" : "finished";
        await backlogAuditRepository.updatePullRequest(audit.id, {
            status,
            pullRequest: next,
            checkedAt: now,
        });
        return {
            ...audit,
            status,
            pullRequest: next,
            pullRequestCheckedAt: now.toISOString(),
        };
    } catch (error) {
        logEvent("github", "backlog-audit-pull-request-refresh-failed", {
            boardId: board.id,
            code: failureCode(error),
        });
        return audit;
    }
}
