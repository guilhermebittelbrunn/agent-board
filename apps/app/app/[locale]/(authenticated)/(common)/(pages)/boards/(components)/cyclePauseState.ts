import type { CardDTO, CycleDTO } from "@repo/sdk/src/types";

export type CyclePauseState =
    | { kind: "pausing"; count: number }
    | { kind: "paused" };

/**
 * A paused cycle says "pausing" while a card of it still runs a stage, and "paused" once none
 * does; the cycle stores no second status for that.
 */
export function cyclePauseState(
    cycle: Pick<CycleDTO, "status">,
    cards: readonly Pick<CardDTO, "state">[]
): CyclePauseState | null {
    if (cycle.status !== "paused") {
        return null;
    }
    const count = cards.filter((card) => card.state === "running").length;
    return count > 0 ? { kind: "pausing", count } : { kind: "paused" };
}
