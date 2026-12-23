import { displayCardState } from "./cardEvent";
import { type CardTurnInput, type CardTurnOptions, cardTurn } from "./run";

export const CARD_FILTER_TURNS = ["you", "runner"] as const;
export type CardFilterTurn = (typeof CARD_FILTER_TURNS)[number];

export const CARD_FILTER_STATUSES = [
    "running",
    "waiting",
    "failed",
    "pull_request_open",
] as const;
export type CardFilterStatus = (typeof CARD_FILTER_STATUSES)[number];

/** Fields combine with AND; values of one field combine with OR; an empty field does not restrict. */
export type CardFilter = {
    turns: CardFilterTurn[];
    statuses: CardFilterStatus[];
    cycleIds: string[];
};

export const EMPTY_CARD_FILTER: CardFilter = {
    turns: [],
    statuses: [],
    cycleIds: [],
};

export type CardFilterTarget = CardTurnInput & { cycleId: string | null };

export type CardFilterOptions<Card extends CardFilterTarget> =
    CardTurnOptions & {
        /** The cycle a card belongs to; absent means `card.cycleId`. */
        cycleIdOf?: (card: Card) => string | null;
    };

const knownValues = <Value extends string>(
    known: readonly Value[],
    input: readonly string[] = []
): Value[] => known.filter((value) => input.includes(value));

export function normalizeCardFilter(input: {
    turns?: readonly string[];
    statuses?: readonly string[];
    cycleIds?: readonly string[];
}): CardFilter {
    const cycleIds = (input.cycleIds ?? [])
        .map((cycleId) => cycleId.trim())
        .filter((cycleId) => cycleId !== "");
    return {
        turns: knownValues(CARD_FILTER_TURNS, input.turns),
        statuses: knownValues(CARD_FILTER_STATUSES, input.statuses),
        cycleIds: [...new Set(cycleIds)],
    };
}

export const isCardFilterActive = (filter: CardFilter): boolean =>
    filter.turns.length + filter.statuses.length + filter.cycleIds.length > 0;

const statusMatches = (
    status: CardFilterStatus,
    card: CardFilterTarget,
    turn: ReturnType<typeof cardTurn>
): boolean => {
    switch (status) {
        case "running":
            return turn === "runner";
        case "waiting":
            return displayCardState(card) === "waiting_input";
        case "failed":
            return displayCardState(card) === "failed";
        case "pull_request_open":
            return card.pullRequest?.state === "open";
        default:
            return false;
    }
};

export function cardMatchesFilter<Card extends CardFilterTarget>(
    card: Card,
    filter: CardFilter,
    options: CardFilterOptions<Card> = {}
): boolean {
    const { cycleIdOf, ...turnOptions } = options;
    const turn = cardTurn(card, turnOptions);

    if (filter.turns.length > 0) {
        const matchesTurn = filter.turns.some((wanted) =>
            wanted === "you"
                ? turn === "you"
                : turn === "runner" || turn === "waiting_runner"
        );
        if (!matchesTurn) {
            return false;
        }
    }
    if (
        filter.statuses.length > 0 &&
        !filter.statuses.some((status) => statusMatches(status, card, turn))
    ) {
        return false;
    }
    if (filter.cycleIds.length > 0) {
        const cycleId = cycleIdOf ? cycleIdOf(card) : card.cycleId;
        return cycleId !== null && filter.cycleIds.includes(cycleId);
    }
    return true;
}

export function filterCards<Card extends CardFilterTarget>(
    cards: readonly Card[],
    filter: CardFilter,
    options: CardFilterOptions<Card> = {}
): Card[] {
    if (!isCardFilterActive(filter)) {
        return [...cards];
    }
    return cards.filter((card) => cardMatchesFilter(card, filter, options));
}
