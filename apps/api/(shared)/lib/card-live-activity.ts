import type { CardLiveActivity } from "@repo/kanban-contract";
import type { RunRecord } from "@/(shared)/mappers/run.mapper";

/** One entry per running card run with an action; `null` when the runs were not read. */
export function cardLiveActivityOf(
    runs: RunRecord[] | null
): CardLiveActivity[] | null {
    if (runs === null) {
        return null;
    }
    return runs.flatMap((run) =>
        run.kind === "card" &&
        run.status === "running" &&
        run.cardId !== "" &&
        run.lastAction
            ? [{ ...run.lastAction, cardId: run.cardId, runId: run.id }]
            : []
    );
}
