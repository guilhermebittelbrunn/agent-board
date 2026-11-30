import { isDiscoveryLive } from "@repo/kanban-contract";
import type { DiscoveryDTO } from "@repo/sdk/src/types";

/** How often a discovery is read again while it waits in the queue or runs. */
export const ACTIVE_DISCOVERY_REFETCH_MS = 15_000;

type Pollable = Pick<DiscoveryDTO, "status">;

/** The `refetchInterval` of a query of discoveries: polls only while one is live. */
export function activeDiscoveryRefetchInterval(
    data: Pollable | Pollable[] | undefined
): number | false {
    if (data === undefined) {
        return false;
    }
    const live = Array.isArray(data)
        ? data.some((discovery) => isDiscoveryLive(discovery.status))
        : isDiscoveryLive(data.status);
    return live ? ACTIVE_DISCOVERY_REFETCH_MS : false;
}

/** The `refetchOnWindowFocus` of a query of discoveries: one read on coming back while one is live. */
export const activeDiscoveryRefetchOnFocus = (
    data: Pollable | Pollable[] | undefined
): "always" | false =>
    activeDiscoveryRefetchInterval(data) === false ? false : "always";
