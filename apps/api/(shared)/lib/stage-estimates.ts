import {
    computeStageEstimates,
    type StageEstimates,
} from "@repo/kanban-contract";
import type { BoardDTO } from "@repo/sdk/src/types";
import { runRepository } from "@/(shared)/repositories/run.repository";

export const STAGE_ESTIMATE_READ_LIMIT = 200;
const ALL_FINISHED = new Date(0);

export async function loadStageEstimates(
    board: Pick<BoardDTO, "id" | "config">,
    now: Date = new Date()
): Promise<StageEstimates> {
    const runs = await runRepository.listFinishedSince(
        board.id,
        ALL_FINISHED,
        STAGE_ESTIMATE_READ_LIMIT
    );
    return computeStageEstimates({
        now,
        stageKeys: board.config.stages.map((stage) => stage.key),
        runs: runs
            .filter((run) => run.deletedAt === null)
            .map((run) => ({ ...run, resumed: Boolean(run.continuation) })),
    });
}
