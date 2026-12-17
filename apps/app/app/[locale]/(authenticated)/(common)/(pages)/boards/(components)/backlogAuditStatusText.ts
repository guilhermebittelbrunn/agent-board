import type { BacklogAuditDTO } from "@repo/sdk/src/types";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

/** What the audit is doing or how it ended, in the words of the notice. */
export function backlogAuditStatusText(
    audit: BacklogAuditDTO,
    boardsDictionary: BoardsDictionary
): string {
    const statusCopy = boardsDictionary.board.backlogAudit.status;
    const { pullRequest } = audit;
    switch (audit.status) {
        case "queued":
            return statusCopy.queued;
        case "running":
            return statusCopy.running;
        case "pr_open":
            return fillMessage(statusCopy.prOpen, {
                number: pullRequest?.number ?? "",
            });
        case "finished":
            if (pullRequest === null) {
                return statusCopy.empty;
            }
            return fillMessage(
                pullRequest.state === "merged"
                    ? statusCopy.merged
                    : statusCopy.closed,
                { number: pullRequest.number }
            );
        default:
            if (audit.pullRequestError !== null) {
                return fillMessage(statusCopy.failedPullRequest, {
                    branch: audit.branch,
                });
            }
            return audit.endReason === "runner_outdated"
                ? statusCopy.failedRunnerOutdated
                : statusCopy.failed;
    }
}
