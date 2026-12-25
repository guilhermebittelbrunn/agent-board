import { isEmulated } from "@repo/auth/emulator";
import { BOARD_CLOCK_INTERVAL_MS } from "@repo/kanban-contract";
import type { BoardDTO } from "@repo/sdk/src/types";
import { logEvent } from "@repo/shared/utils/helpers/log";
import { isFirestoreQuotaError } from "@/(shared)/infra/firestore-errors";
import { fixChecksAutomatically } from "@/(shared)/lib/pull-request/pull-request-checks";
import { resolveConflictsAutomatically } from "@/(shared)/lib/pull-request/pull-request-conflict";
import { reconcilePullRequests } from "@/(shared)/lib/pull-request/pull-request-sync";
import { runAfterResponse } from "@/(shared)/lib/run-after-response";
import {
    type BoardSyncState,
    isReleaseDue,
} from "@/(shared)/mappers/board.mapper";
import type { RunRecord } from "@/(shared)/mappers/run.mapper";
import { boardRepository } from "@/(shared)/repositories/board.repository";
import { runDueCycleSchedule } from "./cycle-schedule";
import { liveRunsOf, tick } from "./orchestrator";
import { processReleaseQueue } from "./release";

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

export const isClockDue = (
    sync: Pick<BoardSyncState, "clockMovedAt">,
    now: Date
): boolean =>
    sync.clockMovedAt === null ||
    now.getTime() - sync.clockMovedAt.getTime() >= BOARD_CLOCK_INTERVAL_MS;

/** The fake executor only reports when the clock moves, and a queued run does not say yet who will run it. */
const waitsForFakeExecutor = (runs: RunRecord[]): boolean =>
    isEmulated() &&
    runs.some((run) => run.executor === "fake" || run.status === "queued");

/** Moves the clock at most once an interval; a caller that did not win only reads the live runs. */
async function moveOrRead(
    board: BoardDTO,
    sync: BoardSyncState | null,
    now: Date
): Promise<RunRecord[]> {
    if (sync === null || sync.activeRunCount === 0) {
        return await tick(board, now, sync);
    }
    const moves =
        isClockDue(sync, now) &&
        (await boardRepository.claimClock(
            board.id,
            now,
            BOARD_CLOCK_INTERVAL_MS
        ));
    if (moves) {
        return await tick(board, now, sync);
    }
    const runs = await liveRunsOf(board, sync);
    return waitsForFakeExecutor(runs) ? await tick(board, now, sync) : runs;
}

/**
 * A board read never fails because a timeout or a fake result could not be applied. An
 * exhausted quota is the exception: the read that follows would fail the same way, after
 * another round of retries. `sync: null` moves the clock at once; with the board's counters it
 * moves at most once an interval. Answers the live runs read, or `null` when that failed.
 */
export async function tickSafely(
    board: BoardDTO,
    sync: BoardSyncState | null = null
): Promise<RunRecord[] | null> {
    const now = new Date();
    let liveRuns: RunRecord[] | null = null;
    try {
        liveRuns = await moveOrRead(board, sync, now);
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
    if (sync !== null && isReleaseDue(sync.releaseQueue, now)) {
        runAfterResponse(() => processReleaseQueue(board.id));
    }
    return liveRuns;
}
