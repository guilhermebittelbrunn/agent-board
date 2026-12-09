import {
    type BoardConfig,
    cardDiscardRefusal,
    isDeliveredSpec,
} from "@repo/kanban-contract";
import type { CardDTO } from "@repo/sdk/src/types";

export const NOT_READY_GROUPS = [
    "approvable",
    "dependency",
    "frontmatter",
    "status",
    "orphan",
    "delivered",
] as const;
export type NotReadyGroupKey = (typeof NOT_READY_GROUPS)[number];

export type NotReadyGroup = { key: NotReadyGroupKey; cards: CardDTO[] };

function groupOf(
    card: CardDTO,
    backlog: Pick<BoardConfig["backlog"], "doneStatus">
): NotReadyGroupKey {
    if (card.orphan) {
        return "orphan";
    }
    if (isDeliveredSpec(card.spec.status, backlog)) {
        return "delivered";
    }
    switch (card.blockers[0]?.reason) {
        case "frontmatter_invalid":
            return "frontmatter";
        case "status_blocked":
            return "status";
        case "dependency_pending":
        case "dependency_missing":
            return "dependency";
        default:
            return "approvable";
    }
}

/** The not-ready cards of Tasks split by what keeps them out, empty groups left out, in queue order. */
export function groupNotReadyCards(
    cards: CardDTO[],
    backlog: Pick<BoardConfig["backlog"], "doneStatus">
): NotReadyGroup[] {
    const byOrder = [...cards].sort((a, b) => a.order - b.order);
    return NOT_READY_GROUPS.map((key) => ({
        key,
        cards: byOrder.filter((card) => groupOf(card, backlog) === key),
    })).filter((group) => group.cards.length > 0);
}

/** The cards of a not-ready group the API would let a person discard right now. */
export function discardableCards(group: NotReadyGroup): CardDTO[] {
    return group.cards.filter((card) => cardDiscardRefusal(card) === null);
}

/** The status the backlog blocked the card on, as written in its spec. */
export function blockedStatusOf(card: CardDTO): string {
    const [blocker] = card.blockers;
    return blocker?.reason === "status_blocked"
        ? blocker.status
        : (card.spec.status ?? "");
}
