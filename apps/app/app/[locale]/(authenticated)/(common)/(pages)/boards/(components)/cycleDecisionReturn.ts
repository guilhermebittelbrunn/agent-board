import { type BoardConfig, cycleReturnStageKey } from "@repo/kanban-contract";
import type { CardDTO, CycleDecisionDTO } from "@repo/sdk/src/types";

export type DecisionReturn = {
    stageKey: string | null;
    /** The stages the card runs again, from the one it goes back to up to where it stands. */
    redoStageKeys: string[];
    /** A pending change of the same spec that goes back to an earlier stage than this one. */
    earlierStageKey: string | null;
};

const isPendingChange = (decision: Pick<CycleDecisionDTO, "review">) =>
    decision.review?.verdict === "change" && decision.review.appliedAt === null;

/**
 * Where the spec goes back to when a decision changes: the stage of its report, or the earliest
 * stage among the spec's other pending changes.
 */
export function decisionReturn(input: {
    config: Pick<BoardConfig, "stages">;
    decision: Pick<CycleDecisionDTO, "slug" | "stageKey" | "eventId" | "index">;
    decisions: readonly CycleDecisionDTO[];
    card: Pick<CardDTO, "lane" | "stageKey"> | undefined;
}): DecisionReturn {
    const { config, decision, card } = input;
    const others = input.decisions.filter(
        (other) =>
            other.slug === decision.slug &&
            isPendingChange(other) &&
            !(
                other.eventId === decision.eventId &&
                other.index === decision.index
            )
    );
    const own = decision.stageKey === null ? [] : [decision.stageKey];
    const otherKeys = others.flatMap((other) =>
        other.stageKey === null ? [] : [other.stageKey]
    );
    const stageKey = cycleReturnStageKey(config, [...own, ...otherKeys]);
    const ownKey = cycleReturnStageKey(config, own);
    const earlierStageKey =
        stageKey !== null && stageKey !== ownKey ? stageKey : null;
    const order = config.stages.map((stage) => stage.key);
    const from = stageKey === null ? -1 : order.indexOf(stageKey);
    const to =
        card?.lane === "stage" && card.stageKey !== null
            ? order.indexOf(card.stageKey)
            : -1;
    return {
        stageKey,
        redoStageKeys: from >= 0 && to > from ? order.slice(from, to + 1) : [],
        earlierStageKey,
    };
}
