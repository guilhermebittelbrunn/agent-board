import {
    type CardFilter,
    type CardFilterOptions,
    filterCards,
    isCardFilterActive,
} from "@repo/kanban-contract";
import type { CardDTO } from "@repo/sdk/src/types";
import type { GroupedBoard } from "./groupCardsByColumn";

/** Inactive filter hands back the same `grouped`, so the memoized cards do not re-render. */
export function filterGroupedBoard(
    grouped: GroupedBoard,
    filter: CardFilter,
    options: CardFilterOptions<CardDTO>
): { grouped: GroupedBoard; matched: number; total: number } {
    const total = grouped.columns.reduce(
        (sum, { cards }) => sum + cards.length,
        0
    );
    if (!isCardFilterActive(filter)) {
        return { grouped, matched: total, total };
    }
    const columns = grouped.columns.map(({ column, cards }) => ({
        column,
        cards: filterCards(cards, filter, options),
        total: cards.length,
        sourceIndexes: new Map(cards.map((card, index) => [card.id, index])),
    }));
    return {
        grouped: { ...grouped, columns },
        matched: columns.reduce((sum, { cards }) => sum + cards.length, 0),
        total,
    };
}
