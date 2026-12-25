import {
    applyBaseCheckFailure,
    type BaseCheckSuite,
    baseChecksWatching,
    isDeliveryReverted,
    isFixableConclusion,
} from "@repo/kanban-contract";
import { notifyBaseChecksFailed } from "@/(shared)/lib/board-notifications";
import type { boardRepository } from "@/(shared)/repositories/board.repository";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { appendBoardUpdate, pullRequestEventText } from "./pull-request-events";
import type { ParsedBaseCheckSuite } from "./pull-request-webhook";

type WebhookBoard = NonNullable<
    Awaited<ReturnType<typeof boardRepository.findById>>
>;

export const baseCheckUrl = (
    repositoryFullName: string,
    suite: BaseCheckSuite
): string =>
    `https://github.com/${repositoryFullName}/commit/${suite.headSha}/checks?check_suite_id=${suite.id}`;

/**
 * A failed suite on the base branch is the board's concern only when it ran on the commit
 * a card's merge left there, within a day of that merge; the first failure closes the watch.
 */
export async function recordBaseCheckSuite(
    board: WebhookBoard,
    parsed: ParsedBaseCheckSuite,
    now: Date
): Promise<boolean> {
    const { suite } = parsed;
    if (
        suite.headBranch !== board.config.baseBranch ||
        !isFixableConclusion(suite.conclusion)
    ) {
        return false;
    }
    const cards = await cardRepository.listByBoard(board.id);
    const url = baseCheckUrl(parsed.repositoryFullName, suite);
    let handled = false;
    for (const card of cards) {
        if (
            isDeliveryReverted(card) ||
            !baseChecksWatching(card.pullRequest, suite.headSha, now)
        ) {
            continue;
        }
        let recorded = false;
        const updated = await cardRepository.updatePullRequest(
            card.id,
            (stored) => {
                const next =
                    stored.pullRequest &&
                    applyBaseCheckFailure(stored.pullRequest, suite, url, now);
                recorded = Boolean(next);
                return next ? { pullRequest: next } : null;
            }
        );
        if (!(recorded && updated?.pullRequest)) {
            continue;
        }
        handled = true;
        await appendBoardUpdate(
            updated,
            pullRequestEventText.baseChecksFailed(
                updated.pullRequest.number,
                updated.pullRequest.baseRef,
                suite.name,
                url
            )
        );
        await notifyBaseChecksFailed(board, updated);
    }
    return handled;
}
