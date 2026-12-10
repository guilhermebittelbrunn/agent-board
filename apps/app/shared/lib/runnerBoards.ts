import type { RunnerDTO } from "@repo/sdk/src/types";

export type RunnerBoard = { boardId: string; boardName: string };

/** The distinct boards an online runner is running on, in run order; none for an idle or offline runner. */
export function runnerBoards(runner: RunnerDTO): RunnerBoard[] {
    if (!runner.online) {
        return [];
    }
    const boards = new Map<string, string>();
    for (const run of runner.currentRuns) {
        if (run.boardName !== null && !boards.has(run.boardId)) {
            boards.set(run.boardId, run.boardName);
        }
    }
    return [...boards].map(([boardId, boardName]) => ({ boardId, boardName }));
}
