import type {
    CardChangesDTO,
    CardDTO,
    CardLiveActivityDTO,
} from "@repo/sdk/src/types";

/**
 * Applies a read of the board's cards to the list the screen has: `unchanged` keeps the same
 * array, `changes` replaces by slug, appends the new ones and drops the removed ones, and
 * `full` (or a screen with nothing yet) takes the answer as it is.
 */
export function mergeCardChanges(
    current: CardDTO[] | undefined,
    changes: CardChangesDTO
): CardDTO[] {
    const { mode, removedSlugs } = changes.meta;
    if (current === undefined || mode === "full") {
        return changes.cards;
    }
    if (mode === "unchanged") {
        return current;
    }
    const removed = new Set(removedSlugs);
    const changed = new Map(changes.cards.map((card) => [card.slug, card]));
    const merged = current
        .filter((card) => !removed.has(card.slug))
        .map((card) => changed.get(card.slug) ?? card);
    const known = new Set(current.map((card) => card.slug));
    const added = changes.cards.filter(
        (card) => !(known.has(card.slug) || removed.has(card.slug))
    );
    return [...merged, ...added];
}

const sameActivity = (
    left?: CardLiveActivityDTO | null,
    right?: CardLiveActivityDTO | null
) =>
    (left ?? null) === (right ?? null) ||
    (left != null &&
        right != null &&
        left.runId === right.runId &&
        left.at === right.at &&
        left.name === right.name &&
        left.detail === right.detail &&
        left.subagent === right.subagent);

/**
 * Copies the last action of each running card onto the card. Only a card whose action changed
 * gets a new object, so the memoized card components skip the rest; `null` means the API did
 * not read the runs, and the cards keep what they had.
 */
export function applyLiveActivity(
    cards: CardDTO[],
    activity: CardLiveActivityDTO[] | null | undefined
): CardDTO[] {
    if (activity == null) {
        return cards;
    }
    const byCard = new Map(activity.map((item) => [item.cardId, item]));
    let changed = false;
    const next = cards.map((card) => {
        const found = byCard.get(card.id);
        const liveActivity =
            found && found.runId === card.activeRunId ? found : null;
        if (sameActivity(card.liveActivity, liveActivity)) {
            return card;
        }
        changed = true;
        return { ...card, liveActivity };
    });
    return changed ? next : cards;
}
