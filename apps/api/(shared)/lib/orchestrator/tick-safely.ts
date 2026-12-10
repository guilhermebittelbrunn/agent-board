import type { BoardDTO } from "@repo/sdk/src/types";
import { logEvent } from "@repo/shared/utils/helpers/log";
import { isFirestoreQuotaError } from "@/(shared)/infra/firestore-errors";
import { fixChecksAutomatically } from "@/(shared)/lib/pull-request/pull-request-checks";
import { resolveConflictsAutomatically } from "@/(shared)/lib/pull-request/pull-request-conflict";
import { reconcilePullRequests } from "@/(shared)/lib/pull-request/pull-request-sync";
import type { BoardSyncState } from "@/(shared)/mappers/board.mapper";
import { runDueCycleSchedule } from "./cycle-schedule";
import { tick } from "./orchestrator";

async function runScheduleSafely(board: BoardDTO, now: Date): Promise<void> {
    try {
        await runDueCycleSchedule(board, now);
    } catch (error) {
        if (isFirestoreQuotaError(error)) {
            throw error;
        }
        logEvent("orchestrator", "cycle_schedule_failed", {
            boardId: board.id,
            name: error instanceof Error ? error.name : "unknown",
        });
    }
}

/**
 * A board read never fails because a timeout or a fake result could not be applied. An
 * exhausted quota is the exception: the read that follows would fail the same way, after
 * another round of retries.
 */
export async function tickSafely(
    board: BoardDTO,
    sync: BoardSyncState | null = null
): Promise<void> {
    const now = new Date();
    try {
        await tick(board, now, sync);
    } catch (error) {
        if (isFirestoreQuotaError(error)) {
            throw error;
        }
        logEvent("orchestrator", "tick_failed", {
            boardId: board.id,
            name: error instanceof Error ? error.name : "unknown",
        });
    }
    await runScheduleSafely(board, now);
    try {
        const checked = await reconcilePullRequests(board, sync, now);
        for (const card of checked) {
            const resolving = await resolveConflictsAutomatically(
                board,
                card,
                now
            );
            if (!resolving) {
                await fixChecksAutomatically(board, card, now);
            }
        }
    } catch (error) {
        if (isFirestoreQuotaError(error)) {
            throw error;
        }
        logEvent("github", "pull-request-reconcile-failed", {
            boardId: board.id,
            name: error instanceof Error ? error.name : "unknown",
        });
    }
}
