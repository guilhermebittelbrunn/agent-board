import {
    type BoardConfig,
    cycleDependencyWarnings,
    occupiesCycleSlot,
} from "@repo/kanban-contract";
import type { CardDTO, CycleDTO } from "@repo/sdk/src/types";

/** Titles of the pending and running items that depend on `slug` and would stay without it. */
export function cycleDependents({
    slug,
    cycle,
    cards,
    backlog,
}: {
    slug: string;
    cycle: Pick<CycleDTO, "items">;
    cards: readonly CardDTO[];
    backlog: Pick<BoardConfig["backlog"], "doneStatus">;
}): string[] {
    const open = cycle.items.filter(
        (item) => item.status === "pending" || occupiesCycleSlot(item.status)
    );
    const dependents = new Set(
        cycleDependencyWarnings({
            selected: open.map((item) => item.slug),
            cards,
            backlog,
        })
            .filter((warning) => warning.dependency === slug)
            .map((warning) => warning.slug)
    );
    return open
        .filter((item) => dependents.has(item.slug))
        .map((item) => item.title);
}
