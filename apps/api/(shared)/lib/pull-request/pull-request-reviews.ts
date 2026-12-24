import type { PullRequestEvent } from "@repo/kanban-contract";
import {
    type NotifiedBoard,
    notifyPullRequestReviewed,
} from "@/(shared)/lib/board-notifications";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";
import { appendBoardUpdate, pullRequestEventText } from "./pull-request-events";

/** The timeline line and the notice of an approval or a change request, once per GitHub review. */
export async function recordPullRequestReview(
    board: NotifiedBoard,
    card: CardRecord,
    review: Extract<PullRequestEvent, { kind: "review_submitted" }>
): Promise<void> {
    const { pullRequest } = card;
    if (pullRequest?.state !== "open" || review.state === "commented") {
        return;
    }
    const { number } = pullRequest;
    const key = `${card.id}_${number}_${review.reviewId}`;
    await appendBoardUpdate(
        card,
        review.state === "approved"
            ? pullRequestEventText.approved(number, review.login)
            : pullRequestEventText.changesRequested(number, review.login),
        `pr-review_${key}`
    );
    if (!review.byBot) {
        await notifyPullRequestReviewed(board, card, {
            dedupeKey: key,
            number,
            state: review.state,
            reviewer: { login: review.login, githubId: review.authorId },
        });
    }
}
