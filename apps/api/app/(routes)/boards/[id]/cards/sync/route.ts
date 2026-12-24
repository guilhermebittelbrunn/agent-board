import { backlogSuspects } from "@repo/kanban-contract";
import type { CardSyncResultDTO } from "@repo/sdk/src/types";
import {
    BACKLOG_SYNC_MAX_FILES,
    readBacklog,
} from "@/(shared)/lib/backlog-read";
import { presentCards } from "@/(shared)/lib/card-artifact-image";
import { sortCards } from "@/(shared)/lib/card-order";
import { planBacklogSync } from "@/(shared)/lib/card-sync";
import { getGithubClient } from "@/(shared)/lib/github/github-client";
import { githubAppNotConfiguredResponse } from "@/(shared)/lib/github/github-errors";
import { boardRepository } from "@/(shared)/repositories/board.repository";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { requireBoardApi } from "@/app/(guards)/board";

export const POST = requireBoardApi("prioritize", async (_req, ctx) => {
    const client = getGithubClient();
    if (!client) {
        return githubAppNotConfiguredResponse();
    }
    const known = await cardRepository.listByBoard(ctx.board.id);
    const read = await readBacklog(client, ctx.board, known);
    if (!read.ok) {
        return read.response;
    }

    // Reading GitHub takes seconds, and a card created meanwhile would be overwritten by the
    // plan of a list that does not have it.
    const existing = await cardRepository.listByBoard(ctx.board.id);
    const now = new Date();
    const plan = planBacklogSync({
        boardId: ctx.board.id,
        existing,
        specs: read.specs,
        config: ctx.board.config,
        now,
    });
    await cardRepository.applySync(ctx.board.id, plan.writes);
    const skipped = [...read.skipped, ...plan.skipped];
    const cards = await cardRepository.listByBoard(ctx.board.id);
    const { suspects, total: suspectTotal } = backlogSuspects({
        cards,
        specs: read.specs,
        backlog: ctx.board.config.backlog,
    });
    const backlogSync = await boardRepository.recordBacklogSync(ctx.board.id, {
        indexPath: read.index.path,
        indexSha: read.index.sha,
        ref: read.index.ref,
        syncedAt: now,
        specCount: plan.specCount,
        skipped: skipped.slice(0, BACKLOG_SYNC_MAX_FILES),
        skippedTotal: skipped.length,
        suspects,
        suspectTotal,
    });

    const data: CardSyncResultDTO = {
        ...plan.summary,
        skipped,
        cards: await presentCards(sortCards(cards)),
        backlogSync,
    };
    return Response.json({ data });
});
