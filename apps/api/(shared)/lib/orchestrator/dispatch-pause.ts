import type { RunPerson } from "@repo/kanban-contract";
import type { BoardDTO } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { boardRepository } from "@/(shared)/repositories/board.repository";
import { runRepository } from "@/(shared)/repositories/run.repository";
import type { OrchestratorRefusal } from "./decide";
import { type Board, pumpBoard, stopRun } from "./orchestrator";

const boardNotFound = (): OrchestratorRefusal => ({
    ok: false,
    code: "BOARD_NOT_FOUND",
    status: HTTP_STATUS.NOT_FOUND,
});

/**
 * Holds every queued run of the board. With `stopRuns`, the card runs already started or
 * waiting for a runner are stopped too, after the pause is stored so that no slot they free
 * promotes the next run.
 */
export async function pauseDispatches(input: {
    board: Board;
    by: RunPerson;
    stopRuns: boolean;
    now?: Date;
}): Promise<
    | OrchestratorRefusal
    | { ok: true; board: BoardDTO; changed: boolean; stoppedRuns: number }
> {
    const now = input.now ?? new Date();
    const paused = await boardRepository.pauseDispatches(
        input.board.id,
        input.by,
        now
    );
    if (paused === null) {
        return boardNotFound();
    }
    let stoppedRuns = 0;
    if (input.stopRuns) {
        const inProgress = (
            await runRepository.listActiveByBoard(input.board.id)
        ).filter((run) => run.kind === "card" && run.status === "running");
        for (const run of inProgress) {
            const stopped = await stopRun({
                board: paused.board,
                slug: run.slug,
                by: input.by,
                now,
            });
            if (stopped.ok) {
                stoppedRuns += 1;
            }
        }
    }
    return {
        ok: true,
        board: paused.board,
        changed: paused.changed,
        stoppedRuns,
    };
}

/** Pumps even when the board was not paused, to finish a resume that stopped before it pumped. */
export async function resumeDispatches(input: {
    board: Board;
    now?: Date;
}): Promise<
    OrchestratorRefusal | { ok: true; board: BoardDTO; changed: boolean }
> {
    const now = input.now ?? new Date();
    const resumed = await boardRepository.resumeDispatches(input.board.id, now);
    if (resumed === null) {
        return boardNotFound();
    }
    await pumpBoard(resumed.board, now);
    return { ok: true, board: resumed.board, changed: resumed.changed };
}
