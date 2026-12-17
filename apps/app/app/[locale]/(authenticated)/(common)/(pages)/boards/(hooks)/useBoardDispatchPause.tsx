import type { BoardDispatchPauseDTO } from "@repo/sdk/src/types";
import { useFindBoardById } from "./useFindBoardById";

/** The board's pause from the board the screen already holds, `null` while it dispatches. */
export function useBoardDispatchPause(
    boardId: string | undefined
): BoardDispatchPauseDTO | null {
    return useFindBoardById(boardId).data?.dispatchPause ?? null;
}
