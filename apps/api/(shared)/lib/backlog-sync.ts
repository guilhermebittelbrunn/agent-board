import { backlogSuspects } from "@repo/kanban-contract";
import type {
    BoardBacklogSyncDTO,
    BoardDTO,
    CardSyncSkipDTO,
} from "@repo/sdk/src/types";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";
import { boardRepository } from "@/(shared)/repositories/board.repository";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { BACKLOG_SYNC_MAX_FILES, readBacklog } from "./backlog-read";
import { type BacklogSyncSummary, planBacklogSync } from "./card-sync";
import type { GithubClient } from "./github/github-client";

export type BacklogSyncRun =
    | { ok: false; response: Response }
    | {
          ok: true;
          before: CardRecord[];
          cards: CardRecord[];
          summary: BacklogSyncSummary;
          skipped: CardSyncSkipDTO[];
          backlogSync: BoardBacklogSyncDTO;
          indexSha: string;
      };

/** Reads the backlog on the base branch and writes the cards and the sync record. */
export async function syncBacklog(
    client: GithubClient,
    board: BoardDTO
): Promise<BacklogSyncRun> {
    const known = await cardRepository.listByBoard(board.id);
    const read = await readBacklog(client, board, known);
    if (!read.ok) {
        return read;
    }

    // Taken after GitHub answers: a card stamped before a slow read falls outside the window
    // the board asks its changes for, and one created meanwhile would be overwritten by the
    // plan of a list that does not have it.
    const now = new Date();
    const before = await cardRepository.listByBoard(board.id);
    const plan = planBacklogSync({
        boardId: board.id,
        existing: before,
        specs: read.specs,
        config: board.config,
        now,
    });
    await cardRepository.applySync(board.id, plan.writes);
    const skipped = [...read.skipped, ...plan.skipped];
    const cards = await cardRepository.listByBoard(board.id);
    const { suspects, total: suspectTotal } = backlogSuspects({
        cards,
        specs: read.specs,
        backlog: board.config.backlog,
    });
    const backlogSync = await boardRepository.recordBacklogSync(board.id, {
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
    return {
        ok: true,
        before,
        cards,
        summary: plan.summary,
        skipped,
        backlogSync,
        indexSha: read.index.sha,
    };
}
