import {
    type BoardConfig,
    type ColumnColor,
    keptCycleItems,
} from "@repo/kanban-contract";
import type { CardDTO, CycleDTO, DiscoveryDTO } from "@repo/sdk/src/types";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { cardColumnId, columnColorOf } from "./columnColor";
import { discoveryStatusText, focusLine } from "./discoveryLabels";
import { stageColumnName } from "./stageColumnName";

export type BoardSearchKind = "card" | "discovery" | "cycle";

export type BoardSearchItem = {
    kind: BoardSearchKind;
    value: string;
    title: string;
    subtitle: string | null;
    /** Color of the column named in `subtitle`; only cards have one. */
    subtitleColor: ColumnColor | null;
    meta: string | null;
    searchText: string;
    recency: string;
    href: string;
};

export type SearchItemContext = {
    boardsDictionary: BoardsDictionary;
    config: Pick<BoardConfig, "stages"> | null;
    columnColors: Record<string, ColumnColor>;
    formatDateTime: (iso: string) => string;
    href: (kind: BoardSearchKind, key: string) => string;
};

export const SEARCH_LIMIT_EMPTY = 5;
export const SEARCH_LIMIT_QUERY = 8;

const COMBINING_MARKS = /[\u0300-\u036f]/g;
const WHITESPACE = /\s+/g;

export function normalizeSearchText(text: string): string {
    return text
        .normalize("NFD")
        .replace(COMBINING_MARKS, "")
        .toLowerCase()
        .replace(WHITESPACE, " ")
        .trim();
}

export function cardColumnLabel(
    card: Pick<CardDTO, "lane" | "ready" | "stageKey">,
    config: Pick<BoardConfig, "stages"> | null,
    boardsDictionary: BoardsDictionary
): string | null {
    const { columns } = boardsDictionary.board;
    if (card.lane === "drafts") {
        return columns.drafts;
    }
    if (card.lane === "done") {
        return columns.done;
    }
    if (card.lane === "discarded") {
        return columns.discarded;
    }
    if (card.lane === "tasks") {
        return card.ready
            ? columns.tasks
            : boardsDictionary.board.notReady.title;
    }
    if (!config) {
        return null;
    }
    return (
        stageColumnName(config, card.stageKey, boardsDictionary) ??
        columns.removedStage
    );
}

export function cardSearchItems(
    cards: readonly CardDTO[],
    context: SearchItemContext
): BoardSearchItem[] {
    return cards.map((card) => {
        const subtitle = cardColumnLabel(
            card,
            context.config,
            context.boardsDictionary
        );
        return {
            kind: "card",
            value: `card:${card.slug}`,
            title: card.title,
            subtitle,
            subtitleColor: columnColorOf(
                cardColumnId(card) ?? "",
                context.columnColors
            ),
            meta: null,
            searchText: normalizeSearchText(`${card.title} ${card.slug}`),
            recency: card.updatedAt,
            href: context.href("card", card.slug),
        };
    });
}

export function discoverySearchItems(
    discoveries: readonly DiscoveryDTO[],
    context: SearchItemContext
): BoardSearchItem[] {
    const copy = context.boardsDictionary.discoveries;
    const separator = copy.history.separator;
    return discoveries.map((discovery) => {
        const title = focusLine(discovery.focus, copy);
        const contextText = discovery.context.trim();
        return {
            kind: "discovery",
            value: `discovery:${discovery.id}`,
            title,
            subtitle: contextText.length > 0 ? contextText : null,
            subtitleColor: null,
            meta: [
                context.formatDateTime(discovery.createdAt),
                discoveryStatusText(discovery, copy),
            ].join(separator),
            searchText: normalizeSearchText(
                `${title} ${copy.focusInline[discovery.focus]} ${contextText}`
            ),
            recency: discovery.createdAt,
            href: context.href("discovery", discovery.id),
        };
    });
}

export function cycleSearchItems(
    cycles: readonly CycleDTO[],
    context: SearchItemContext
): BoardSearchItem[] {
    const cyclesCopy = context.boardsDictionary.cycles;
    const separator = context.boardsDictionary.discoveries.history.separator;
    return cycles.map((cycle) => {
        const items = keptCycleItems(cycle.items);
        const titles = items.map((item) => item.title).join(", ");
        const slugs = items.map((item) => item.slug).join(" ");
        return {
            kind: "cycle",
            value: `cycle:${cycle.id}`,
            title: titles,
            subtitle:
                items.length === 1
                    ? cyclesCopy.list.specsCountOne
                    : fillMessage(cyclesCopy.list.specsCount, {
                          count: items.length,
                      }),
            subtitleColor: null,
            meta: [
                context.formatDateTime(cycle.startedAt ?? cycle.createdAt),
                cyclesCopy.status[cycle.status],
            ].join(separator),
            searchText: normalizeSearchText(`${titles} ${slugs}`),
            recency: cycle.createdAt,
            href: context.href("cycle", cycle.id),
        };
    });
}

export function filterSearchItems(
    items: readonly BoardSearchItem[],
    query: string
): BoardSearchItem[] {
    const words = normalizeSearchText(query).split(" ").filter(Boolean);
    const byRecency = [...items].sort((left, right) =>
        right.recency.localeCompare(left.recency)
    );
    if (words.length === 0) {
        return byRecency.slice(0, SEARCH_LIMIT_EMPTY);
    }
    return byRecency
        .filter((item) => words.every((word) => item.searchText.includes(word)))
        .slice(0, SEARCH_LIMIT_QUERY);
}
