import type { BoardDTO } from "@repo/sdk/src/types";
import { logEvent } from "@repo/shared/utils/helpers/log";
import { isFirestoreQuotaError } from "@/(shared)/infra/firestore-errors";
import type { BoardSyncState } from "@/(shared)/mappers/board.mapper";
import { tick } from "./orchestrator";

/**
 * A board read never fails because a timeout or a fake result could not be applied. An
 * exhausted quota is the exception: the read that follows would fail the same way, after
 * another round of retries.
 */
export async function tickSafely(
    board: BoardDTO,
    sync: BoardSyncState | null = null
): Promise<void> {
    try {
        await tick(board, new Date(), sync);
    } catch (error) {
        if (isFirestoreQuotaError(error)) {
            throw error;
        }
        logEvent("orchestrator", "tick_failed", {
            boardId: board.id,
            name: error instanceof Error ? error.name : "unknown",
        });
    }
}
