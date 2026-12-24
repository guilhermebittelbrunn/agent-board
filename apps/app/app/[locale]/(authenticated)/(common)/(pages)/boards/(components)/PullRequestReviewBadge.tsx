import { Badge } from "@repo/design-system/components/ui/badge";
import type { CardDTO } from "@repo/sdk/src/types";
import { GitPullRequestIcon } from "lucide-react";
import type { BoardsDictionary } from "./boardConfigIssueMessage";

const VARIANT_OF = {
    approved: "success",
    changes_requested: "warning",
} as const;

/** What the reviews of the open pull request add up to; nothing while they are only comments. */
export function PullRequestReviewBadge({
    card,
    boardsDictionary,
}: {
    card: CardDTO;
    boardsDictionary: BoardsDictionary;
}) {
    const { pullRequest } = card;
    const summary = pullRequest?.reviewsSummary;
    if (
        card.lane !== "stage" ||
        pullRequest?.state !== "open" ||
        !(summary === "approved" || summary === "changes_requested")
    ) {
        return null;
    }
    const reviewCopy = boardsDictionary.board.card.pullRequest.review;
    return (
        <Badge
            data-review={summary}
            title={`${reviewCopy.prefix} ${reviewCopy[summary]}`}
            variant={VARIANT_OF[summary]}
        >
            <GitPullRequestIcon aria-hidden />
            <span className="sr-only">{reviewCopy.prefix} </span>
            {reviewCopy[summary]}
        </Badge>
    );
}
