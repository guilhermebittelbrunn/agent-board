import type { BoardConfigIssue } from "@repo/kanban-contract";
import { TriangleAlertIcon } from "lucide-react";
import {
    type BoardsDictionary,
    boardConfigIssueMessage,
} from "./boardConfigIssueMessage";

type BoardConfigIssuesProps = {
    issues: BoardConfigIssue[];
    boardsDictionary: BoardsDictionary;
};

export function BoardConfigIssues({
    issues,
    boardsDictionary,
}: BoardConfigIssuesProps) {
    const issueMessages = boardsDictionary.issues;

    return (
        <ul className="flex flex-col divide-y divide-border">
            {issues.map((issue, index) => (
                <li
                    className="flex flex-col gap-1 py-2 text-sm first:pt-0 last:pb-0"
                    key={`${issue.path}-${issue.rule}-${index}`}
                >
                    <span
                        className="flex items-center gap-1.5 break-all font-medium font-mono text-destructive text-xs"
                        translate="no"
                    >
                        <TriangleAlertIcon
                            aria-label={issueMessages.alertAria}
                            className="size-4 shrink-0"
                            role="img"
                        />
                        {issue.path || issueMessages.wholeFile}
                    </span>
                    <span className="text-pretty">
                        {boardConfigIssueMessage(issue, issueMessages)}
                    </span>
                </li>
            ))}
        </ul>
    );
}
