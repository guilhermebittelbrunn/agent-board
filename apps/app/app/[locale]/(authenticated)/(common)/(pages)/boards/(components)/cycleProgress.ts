import {
    type CardState,
    type CycleItemStatus,
    type CycleMoveDirection,
    cycleContentions,
    displayCardState,
    pendingNeighbors,
    type StageConfig,
} from "@repo/kanban-contract";
import type { CardDTO, CycleDTO } from "@repo/sdk/src/types";

export type CycleProgressCell =
    | { kind: "done" }
    | { kind: "pending" }
    | { kind: "current"; state: CardState; reworkLoops: number }
    | { kind: "pullRequest"; number: number; draft: boolean };

export type CycleProgressRow = {
    slug: string;
    title: string;
    /** `null` for an item taken out of the cycle. */
    position: number | null;
    status: CycleItemStatus;
    removedByLogin: string | null;
    /** The pending items this one can trade places with. */
    neighbors: Record<CycleMoveDirection, string | null>;
    cells: CycleProgressCell[];
    /** Titles of the running items this pending one shares a file with. */
    waitsFor: string[];
};

type Stage = Pick<StageConfig, "key" | "pullRequest">;

function cellsOf(
    card: CardDTO | undefined,
    stages: readonly Stage[]
): CycleProgressCell[] {
    const pending = stages.map((): CycleProgressCell => ({ kind: "pending" }));
    if (card === undefined) {
        return pending;
    }
    if (card.lane === "done") {
        return stages.map((): CycleProgressCell => ({ kind: "done" }));
    }
    const index =
        card.lane === "stage"
            ? stages.findIndex((stage) => stage.key === card.stageKey)
            : -1;
    if (index === -1) {
        return pending;
    }
    return stages.map((stage, stageIndex): CycleProgressCell => {
        if (stageIndex < index) {
            return { kind: "done" };
        }
        if (stageIndex > index) {
            return { kind: "pending" };
        }
        if (stage.pullRequest !== undefined && card.pullRequest !== null) {
            return {
                kind: "pullRequest",
                number: card.pullRequest.number,
                draft: card.pullRequest.draft,
            };
        }
        return {
            kind: "current",
            state: displayCardState(card),
            reworkLoops: card.reworkLoops,
        };
    });
}

/**
 * The spec × stage matrix of the cycle screen. Each cell comes from the card as it is now:
 * the stages before its current one are done, the current one shows the card's state, and
 * the pull request stage shows the pull request once it is open.
 */
export function cycleProgress(
    cycle: Pick<CycleDTO, "items" | "options">,
    cards: readonly CardDTO[],
    stages: readonly Stage[]
): CycleProgressRow[] {
    const bySlug = new Map(cards.map((card) => [card.slug, card]));
    const titles = new Map(cycle.items.map((item) => [item.slug, item.title]));
    const waits = new Map(
        cycleContentions(cycle).map((entry) => [
            entry.slug,
            entry.with.map((slug) => titles.get(slug) ?? slug),
        ])
    );
    return cycle.items.map((item, index) => ({
        slug: item.slug,
        title: item.title,
        position: item.status === "removed" ? null : index + 1,
        status: item.status,
        removedByLogin: item.removedByLogin,
        neighbors: pendingNeighbors(cycle.items, item.slug),
        cells: cellsOf(bySlug.get(item.slug), stages),
        waitsFor: waits.get(item.slug) ?? [],
    }));
}
