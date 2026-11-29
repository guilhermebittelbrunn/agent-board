import {
    isKnownSpecStatus,
    SPEC_STATUSES,
    type SpecStatus,
} from "@repo/kanban-contract";
import type { CardDTO } from "@repo/sdk/src/types";

export type NotReadyGroupKey = SpecStatus | "other" | "orphan";

export type NotReadyGroup = { key: NotReadyGroupKey; cards: CardDTO[] };

const GROUP_ORDER: NotReadyGroupKey[] = [...SPEC_STATUSES, "other", "orphan"];

function groupKeyOf(card: CardDTO): NotReadyGroupKey {
    if (card.orphan) {
        return "orphan";
    }
    return isKnownSpecStatus(card.spec.status) ? card.spec.status : "other";
}

/** Groups in the order of a spec's life, then other statuses, then removed specs; empty ones are left out. */
export function groupNotReadyByStatus(cards: CardDTO[]): NotReadyGroup[] {
    const byKey = new Map<NotReadyGroupKey, CardDTO[]>();
    for (const card of cards) {
        const key = groupKeyOf(card);
        byKey.set(key, [...(byKey.get(key) ?? []), card]);
    }
    return GROUP_ORDER.flatMap((key) => {
        const group = byKey.get(key);
        return group ? [{ key, cards: group }] : [];
    });
}
