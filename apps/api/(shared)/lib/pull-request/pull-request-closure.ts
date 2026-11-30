import type { BoardDTO } from "@repo/sdk/src/types";
import { settlePullRequest } from "@/(shared)/lib/orchestrator/orchestrator";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";
import { appendBoardUpdate, pullRequestEventText } from "./pull-request-events";

/**
 * Writes the closure of a pull request on the timeline and takes the card out of the pull
 * request stage. The webhook, the sync and the merge button all end here, so the timeline
 * says the same thing on every path and a redelivery that finds the pull request already
 * closed says nothing twice.
 */
export async function recordPullRequestClosed(
    board: Pick<BoardDTO, "id" | "config">,
    card: Pick<CardRecord, "id" | "boardId" | "lane" | "stageKey">,
    closure: {
        number: number;
        merged: boolean;
        byLogin: string;
        wasOpen: boolean;
        text?: string;
    }
): Promise<void> {
    if (closure.wasOpen) {
        await appendBoardUpdate(
            card,
            closure.text ??
                (closure.merged
                    ? pullRequestEventText.merged(
                          closure.number,
                          closure.byLogin
                      )
                    : pullRequestEventText.closed(
                          closure.number,
                          closure.byLogin
                      ))
        );
    }
    await settlePullRequest(board, card.id);
}
