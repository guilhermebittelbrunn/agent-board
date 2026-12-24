import { releasedCards } from "@repo/kanban-contract";
import type { BoardDTO, CardSyncResultDTO } from "@repo/sdk/src/types";
import { logEvent } from "@repo/shared/utils/helpers/log";
import { syncBacklog } from "@/(shared)/lib/backlog-sync";
import { presentCards } from "@/(shared)/lib/card-artifact-image";
import { sortCards } from "@/(shared)/lib/card-order";
import { getGithubClient } from "@/(shared)/lib/github/github-client";
import { githubAppNotConfiguredResponse } from "@/(shared)/lib/github/github-errors";
import { releaseCards } from "@/(shared)/lib/orchestrator/release";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";
import { boardRepository } from "@/(shared)/repositories/board.repository";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { requireBoardApi } from "@/app/(guards)/board";

/** The sync already happened, so a failed release is logged and the answer goes out. */
async function releaseAfterSync(
    board: BoardDTO,
    synced: { before: CardRecord[]; cards: CardRecord[]; indexSha: string },
    now: Date
): Promise<CardRecord[]> {
    try {
        const { started, postponed } = await releaseCards({
            board,
            cards: synced.cards,
            released: releasedCards(synced.before, synced.cards),
            indexSha: synced.indexSha,
            lastAttempt: false,
            now,
        });
        for (const card of postponed) {
            await boardRepository.requestRelease(board.id, card.slug);
        }
        if (started > 0) {
            return await cardRepository.listByBoard(board.id);
        }
    } catch (error) {
        logEvent("orchestrator", "release_failed", {
            boardId: board.id,
            name: error instanceof Error ? error.name : "unknown",
        });
    }
    return synced.cards;
}

export const POST = requireBoardApi("prioritize", async (_req, ctx) => {
    const client = getGithubClient();
    if (!client) {
        return githubAppNotConfiguredResponse();
    }
    const now = new Date();
    const synced = await syncBacklog(client, ctx.board, now);
    if (!synced.ok) {
        return synced.response;
    }
    const cards = await releaseAfterSync(ctx.board, synced, now);

    const data: CardSyncResultDTO = {
        ...synced.summary,
        skipped: synced.skipped,
        cards: await presentCards(sortCards(cards)),
        backlogSync: synced.backlogSync,
    };
    return Response.json({ data });
});
