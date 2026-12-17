import { Badge } from "@repo/design-system/components/ui/badge";
import { Skeleton } from "@repo/design-system/components/ui/skeleton";
import type { BoardWaitingDTO } from "@repo/sdk/src/types";
import { GitPullRequestIcon } from "lucide-react";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

type BoardWaitingCountsProps = {
    waiting: BoardWaitingDTO | undefined;
    loading: boolean;
    pullRequestColumn: string | null;
    boardsDictionary: BoardsDictionary;
};

export function BoardWaitingCounts({
    waiting,
    loading,
    pullRequestColumn,
    boardsDictionary,
}: BoardWaitingCountsProps) {
    if (loading) {
        return <Skeleton aria-hidden className="h-5 w-28 rounded-full" />;
    }
    if (!waiting) {
        return null;
    }
    const copy = boardsDictionary.list.waiting;
    const column = pullRequestColumn ?? "";
    const label = (count: number, many: string, one: string) =>
        fillMessage(count === 1 ? one : many, { count, column });

    const badges = [
        {
            key: "waitingInput",
            count: waiting.waitingInput,
            variant: "warning" as const,
            dot: true,
            icon: false,
            visible: copy.waitingInput,
            full: label(
                waiting.waitingInput,
                copy.waitingInputLabel,
                copy.waitingInputLabelOne
            ),
        },
        {
            key: "failed",
            count: waiting.failed,
            variant: "destructive" as const,
            dot: false,
            icon: false,
            visible: copy.failed,
            full: label(waiting.failed, copy.failedLabel, copy.failedLabelOne),
        },
        {
            key: "awaitingPullRequest",
            count: pullRequestColumn === null ? 0 : waiting.awaitingPullRequest,
            variant: "neutral" as const,
            dot: false,
            icon: true,
            visible: copy.pullRequest,
            full: label(
                waiting.awaitingPullRequest,
                copy.pullRequestLabel,
                copy.pullRequestLabelOne
            ),
        },
    ].filter((badge) => badge.count > 0);

    if (badges.length === 0) {
        return null;
    }

    return (
        <div className="flex flex-wrap gap-1.5 tabular-nums">
            {badges.map((badge) => (
                <Badge
                    className="max-w-full"
                    dot={badge.dot}
                    key={badge.key}
                    variant={badge.variant}
                >
                    {badge.icon ? <GitPullRequestIcon aria-hidden /> : null}
                    <span aria-hidden className="min-w-0 truncate">
                        {fillMessage(badge.visible, {
                            count: badge.count,
                            column,
                        })}
                    </span>
                    <span className="sr-only">{badge.full}</span>
                </Badge>
            ))}
        </div>
    );
}
