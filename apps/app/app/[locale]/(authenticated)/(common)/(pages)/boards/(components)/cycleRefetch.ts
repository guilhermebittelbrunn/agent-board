import { isCycleActive } from "@repo/kanban-contract";
import type { CycleDTO } from "@repo/sdk/src/types";

/** How often a cycle is read again while it waits in the queue, runs or is paused. */
export const ACTIVE_CYCLE_REFETCH_MS = 15_000;

export const isCycleLive = (cycle: Pick<CycleDTO, "status">): boolean =>
    isCycleActive(cycle.status);

/** The `refetchInterval` of a query of cycles: polls only while one is live. */
export function activeCycleRefetchInterval(
    data: Pick<CycleDTO, "status"> | Pick<CycleDTO, "status">[] | undefined
): number | false {
    if (data === undefined) {
        return false;
    }
    const live = Array.isArray(data)
        ? data.some(isCycleLive)
        : isCycleLive(data);
    return live ? ACTIVE_CYCLE_REFETCH_MS : false;
}

/** The `refetchOnWindowFocus` of a query of cycles: one read on coming back while one is live. */
export const activeCycleRefetchOnFocus = (
    data: Pick<CycleDTO, "status"> | Pick<CycleDTO, "status">[] | undefined
): "always" | false =>
    activeCycleRefetchInterval(data) === false ? false : "always";
