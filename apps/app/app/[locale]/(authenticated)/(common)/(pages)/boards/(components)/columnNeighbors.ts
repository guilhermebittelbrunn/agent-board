import type { BoardConfig } from "@repo/kanban-contract";
import type { CardDTO } from "@repo/sdk/src/types";
import { groupCardsByColumn, isNotReadyColumn } from "./groupCardsByColumn";
import { groupNotReadyCards } from "./notReadyGroups";

export type ColumnNeighbors = {
    previous: CardDTO | null;
    next: CardDTO | null;
};

/**
 * The cards above and below `current` in its Kanban column. `current` replaces the listed
 * copy of the same card, since the list can still show it in the column it just left.
 */
export function columnNeighbors(
    cards: readonly CardDTO[],
    current: CardDTO,
    config: BoardConfig
): ColumnNeighbors {
    const merged = [
        ...cards.filter((card) => card.slug !== current.slug),
        current,
    ];
    const inColumn = groupCardsByColumn(merged, config).columns.find(
        ({ cards: columnCards }) =>
            columnCards.some((card) => card.slug === current.slug)
    );
    if (!inColumn) {
        return { previous: null, next: null };
    }
    const ordered = isNotReadyColumn(inColumn.column)
        ? groupNotReadyCards(inColumn.cards, config.backlog).flatMap(
              (group) => group.cards
          )
        : inColumn.cards;
    const index = ordered.findIndex((card) => card.slug === current.slug);
    return {
        previous: ordered[index - 1] ?? null,
        next: ordered[index + 1] ?? null,
    };
}
