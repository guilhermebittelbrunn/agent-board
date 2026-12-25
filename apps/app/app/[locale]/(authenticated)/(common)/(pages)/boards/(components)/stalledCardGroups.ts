import {
    canApproveSpec,
    cardTurn,
    displayCardState,
    draftStatus,
    isAwaitingApproval,
    type StalledCard,
    type StalledDays,
    stalledCards,
} from "@repo/kanban-contract";
import type { CardDTO } from "@repo/sdk/src/types";
import type { BoardsDictionary } from "./boardConfigIssueMessage";

export const STALLED_GROUPS = [
    "failed",
    "waiting_input",
    "approval",
    "pull_request",
    "queued",
    "running",
    "idle",
] as const;
export type StalledGroupKey = (typeof STALLED_GROUPS)[number];
export type StalledGroup = {
    key: StalledGroupKey;
    items: StalledCard<CardDTO>[];
};

function groupOf(card: CardDTO): StalledGroupKey {
    if (card.lane === "drafts" && draftStatus(card) === "failed") {
        return "failed";
    }
    const state = displayCardState(card);
    if (state === "running" && cardTurn(card) === "waiting_runner") {
        return "queued";
    }
    if (state === "idle" && card.pullRequest?.state === "open") {
        return "pull_request";
    }
    if (isAwaitingApproval(card) || canApproveSpec(card)) {
        return "approval";
    }
    return state;
}

/** The stalled cards split by state, the ones that need a person first, empty groups left out. */
export function groupStalledCards(
    cards: readonly CardDTO[],
    now: Date,
    days: StalledDays
): StalledGroup[] {
    const stalled = stalledCards(cards, now, days);
    return STALLED_GROUPS.map((key) => ({
        key,
        items: stalled.filter(({ card }) => groupOf(card) === key),
    })).filter((group) => group.items.length > 0);
}

export function stalledGroupLabel(
    key: StalledGroupKey,
    boardsDictionary: BoardsDictionary
): string {
    const cardCopy = boardsDictionary.board.card;
    if (key === "approval") {
        return boardsDictionary.metrics.stalled.approval;
    }
    return key === "pull_request"
        ? cardCopy.turn.pullRequestOpen
        : cardCopy.states[key];
}
