import type { BoardConfig } from "@repo/kanban-contract";
import type { TriggerRequest } from "./TriggerStageDialog";

/** A rerun, or a card sent back to an earlier stage, is where the person says what to change. */
export function acceptsStageFeedback(
    request: Pick<TriggerRequest, "card" | "stageKey" | "kind">,
    config: Pick<BoardConfig, "stages">
): boolean {
    if (request.kind === "rerun" || request.kind === "revise") {
        return true;
    }
    if (
        request.kind !== "drag" ||
        request.card.lane !== "stage" ||
        request.card.stageKey === null
    ) {
        return false;
    }
    const keys = config.stages.map((stage) => stage.key);
    const from = keys.indexOf(request.card.stageKey);
    const to = keys.indexOf(request.stageKey);
    return from !== -1 && to !== -1 && to < from;
}
