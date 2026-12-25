import type { PullRequestEvent } from "@repo/kanban-contract";
import {
    type NotifiedBoard,
    notifyPullRequestReviewed,
} from "@/(shared)/lib/board-notifications";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";
import { appendBoardUpdate, pullRequestEventText } from "./pull-request-events";

/**
 * The timeline line and the notice of an approval or a change request, once per GitHub review. A
 * delivery that arrives after the person reviewed again is only history, so it notifies nobody.
 */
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
    const stillCounts = pullRequest.reviews.some(
        (stored) => stored.reviewId === review.reviewId
    );
    if (stillCounts && !review.byBot) {
        await notifyPullRequestReviewed(board, card, {
            dedupeKey: key,
            number,
            state: review.state,
            reviewer: { login: review.login, githubId: review.authorId },
        });
    }
}
