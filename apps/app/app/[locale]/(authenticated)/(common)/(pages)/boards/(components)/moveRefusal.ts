import {
    type BoardConfig,
    type StageOrderRefusal,
    stageOrderRefusal,
} from "@repo/kanban-contract";
import type { CardDTO } from "@repo/sdk/src/types";
import { type BoardScreenColumn, moveTargetOf } from "./groupCardsByColumn";

type MovingCard = Pick<CardDTO, "lane" | "stageKey" | "lastRun">;

export function moveRefusalOf(
    card: MovingCard,
    column: BoardScreenColumn,
    config: BoardConfig
): StageOrderRefusal | null {
    const target = moveTargetOf(column);
    return target === null ? null : stageOrderRefusal(card, target, config);
}

/** Column id to the title of the stage the card must finish first, for every column it may not enter. */
export function blockedColumnsOf(
    card: MovingCard,
    columns: readonly BoardScreenColumn[],
    config: BoardConfig
): Record<string, string> {
    const blocked: Record<string, string> = {};
    for (const column of columns) {
        const refusal = moveRefusalOf(card, column, config);
        if (refusal !== null) {
            blocked[column.id] =
                config.stages.find(
                    (stage) => stage.key === refusal.pendingStageKey
                )?.column ?? refusal.pendingStageKey;
        }
    }
    return blocked;
}
