import { workBaseOf } from "@repo/kanban-contract";
import type { BoardDTO } from "@repo/sdk/src/types";
import { notifyPullRequest } from "@/(shared)/lib/board-notifications";
import { settlePullRequest } from "@/(shared)/lib/orchestrator/orchestrator";
import { processReleaseQueue } from "@/(shared)/lib/orchestrator/release";
import { runAfterResponse } from "@/(shared)/lib/run-after-response";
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
    card: Pick<
        CardRecord,
        "id" | "boardId" | "lane" | "stageKey" | "slug" | "title"
    > &
        Partial<Pick<CardRecord, "cycleWork">>,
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
    // A pull request into a cycle branch delivers nothing yet: nobody is told and nothing is released.
    if (workBaseOf(card) !== null) {
        await settlePullRequest(board, card.id);
        return;
    }
    if (closure.wasOpen && closure.merged) {
        await notifyPullRequest("pr_merged", board, card, closure);
    }
    await settlePullRequest(board, card.id);
    // The backlog read does not fit in the time GitHub waits for a webhook.
    if (closure.merged) {
        runAfterResponse(() => processReleaseQueue(board.id));
    }
}
