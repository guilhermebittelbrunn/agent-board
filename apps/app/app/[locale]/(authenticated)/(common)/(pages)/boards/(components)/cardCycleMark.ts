import { isCycleActive } from "@repo/kanban-contract";
import type { CardDTO, CycleDTO } from "@repo/sdk/src/types";

export type CardCycleMark = { cycleId: string; pending: boolean };
export type CardCycleLink = { href: string; pending: boolean };

export function pendingCycleBySlug(
    cycles: readonly Pick<CycleDTO, "id" | "status" | "items">[]
): ReadonlyMap<string, string> {
    const pending = new Map<string, string>();
    for (const cycle of cycles) {
        if (!isCycleActive(cycle.status)) {
            continue;
        }
        for (const item of cycle.items) {
            if (item.status === "pending") {
                pending.set(item.slug, cycle.id);
            }
        }
    }
    return pending;
}

export function cardCycleMark(
    card: Pick<CardDTO, "slug" | "cycleId">,
    pendingBySlug: ReadonlyMap<string, string>
): CardCycleMark | null {
    if (card.cycleId !== null) {
        return { cycleId: card.cycleId, pending: false };
    }
    const cycleId = pendingBySlug.get(card.slug);
    return cycleId === undefined ? null : { cycleId, pending: true };
}
