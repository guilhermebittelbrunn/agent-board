import {
    type BoardColumn,
    type BoardConfig,
    boardColumns,
} from "@repo/kanban-contract";
import type { CardDTO, MoveCardRequest } from "@repo/sdk/src/types";

/** A stage column that `board.yml` no longer has, kept so its cards stay visible. */
export type RemovedStageColumn = {
    id: `removed:${string}`;
    lane: "stage";
    stageKey: string;
    removed: true;
};

/** Tasks cards whose spec is not ready yet: a column only the screen has, which nobody drops into. */
export type NotReadyColumn = { id: "not-ready"; lane: "notReady" };

/** Cards taken out of the flow: a column only the screen has, last on the board, which nobody drops into. */
export type DiscardedColumn = { id: "discarded"; lane: "discarded" };

export type BoardScreenColumn =
    | BoardColumn
    | RemovedStageColumn
    | NotReadyColumn
    | DiscardedColumn;

export type GroupedColumn = {
    column: BoardScreenColumn;
    cards: CardDTO[];
    /** Cards of the column before a filter cut them; absent without a filter. */
    total?: number;
    /** Index of each card id in the column before a filter, so Tasks keeps its real queue position. */
    sourceIndexes?: ReadonlyMap<string, number>;
};

export type GroupedBoard = {
    columns: GroupedColumn[];
    /** Cards in Tasks whose spec is not ready (orphans included), outside the queue. */
    notReady: CardDTO[];
};

const byOrder = (left: CardDTO, right: CardDTO) =>
    left.order - right.order || left.slug.localeCompare(right.slug);

const byMovedAt = (left: CardDTO, right: CardDTO) =>
    (left.movedAt ?? "").localeCompare(right.movedAt ?? "") ||
    left.slug.localeCompare(right.slug);

const newestFirst = (left: CardDTO, right: CardDTO) =>
    right.createdAt.localeCompare(left.createdAt) ||
    left.order - right.order ||
    left.slug.localeCompare(right.slug);

export const isRemovedStage = (
    column: BoardScreenColumn
): column is RemovedStageColumn => "removed" in column;

export const isNotReadyColumn = (
    column: BoardScreenColumn
): column is NotReadyColumn => column.lane === "notReady";

export const isDiscardedColumn = (
    column: BoardScreenColumn
): column is DiscardedColumn => column.lane === "discarded";

const byDiscardedNewestFirst = (left: CardDTO, right: CardDTO) =>
    (right.movedAt ?? "").localeCompare(left.movedAt ?? "") ||
    left.slug.localeCompare(right.slug);

/**
 * Splits the cards into the columns of the board. A card whose stage left `board.yml`
 * gets a column of its own before Done instead of disappearing.
 */
export function groupCardsByColumn(
    cards: readonly CardDTO[],
    config: BoardConfig
): GroupedBoard {
    const columns = boardColumns(config);
    const knownStages = new Set(config.stages.map((stage) => stage.key));
    const removedStages: string[] = [];
    for (const card of cards) {
        if (
            card.lane === "stage" &&
            card.stageKey !== null &&
            !knownStages.has(card.stageKey) &&
            !removedStages.includes(card.stageKey)
        ) {
            removedStages.push(card.stageKey);
        }
    }

    const notReady = cards
        .filter((card) => card.lane === "tasks" && !card.ready)
        .sort(byOrder);

    const cardsOf = (column: BoardScreenColumn): CardDTO[] => {
        if (isNotReadyColumn(column)) {
            return notReady;
        }
        if (column.lane === "drafts") {
            return cards
                .filter((card) => card.lane === "drafts")
                .sort(newestFirst);
        }
        if (column.lane === "tasks") {
            return cards
                .filter((card) => card.lane === "tasks" && card.ready)
                .sort(byOrder);
        }
        if (column.lane === "done") {
            return cards.filter((card) => card.lane === "done").sort(byMovedAt);
        }
        if (column.lane === "discarded") {
            return cards
                .filter((card) => card.lane === "discarded")
                .sort(byDiscardedNewestFirst);
        }
        return cards
            .filter(
                (card) =>
                    card.lane === "stage" && card.stageKey === column.stageKey
            )
            .sort(byMovedAt);
    };

    const [drafts, ...rest] = columns;
    const done = rest.at(-1) as BoardColumn;
    const ordered: BoardScreenColumn[] = [
        drafts,
        ...(notReady.length > 0
            ? [{ id: "not-ready", lane: "notReady" } as const]
            : []),
        ...rest.slice(0, -1),
        ...removedStages.map(
            (stageKey): RemovedStageColumn => ({
                id: `removed:${stageKey}`,
                lane: "stage",
                stageKey,
                removed: true,
            })
        ),
        done,
        { id: "discarded", lane: "discarded" },
    ];

    return {
        columns: ordered.map((column) => ({ column, cards: cardsOf(column) })),
        notReady,
    };
}

/** Whether a column other than "Não prontas" has a card; the empty board panel shows otherwise. */
export const hasCardOnBoard = (grouped: GroupedBoard): boolean =>
    grouped.columns.some(
        ({ column, cards }) => !isNotReadyColumn(column) && cards.length > 0
    );

/** Tasks and Done take a move; entering a stage column triggers that stage. */
export type ColumnTarget =
    | MoveCardRequest
    | { lane: "stage"; stageKey: string };

/**
 * What dropping a card in this column asks for, `null` for a column nobody can drop into:
 * a removed stage, "Não prontas", and Drafts, which only takes cards born there.
 */
export function moveTargetOf(column: BoardScreenColumn): ColumnTarget | null {
    if (
        isRemovedStage(column) ||
        isNotReadyColumn(column) ||
        isDiscardedColumn(column) ||
        column.lane === "drafts"
    ) {
        return null;
    }
    if (column.lane === "stage") {
        return { lane: "stage", stageKey: column.stageKey };
    }
    return { lane: column.lane };
}

export const isCardInColumn = (
    card: Pick<CardDTO, "lane" | "stageKey">,
    column: BoardScreenColumn
): boolean =>
    card.lane === column.lane &&
    (column.lane !== "stage" || card.stageKey === column.stageKey);

/** The Tasks queue with `slug` moved to `index`, or `null` when nothing changes. */
export function reorderedSlugs(
    queue: readonly CardDTO[],
    slug: string,
    index: number
): string[] | null {
    const slugs = queue.map((card) => card.slug);
    const from = slugs.indexOf(slug);
    const to = Math.max(0, Math.min(index, slugs.length - 1));
    if (from === -1 || from === to) {
        return null;
    }
    slugs.splice(from, 1);
    slugs.splice(to, 0, slug);
    return slugs;
}
