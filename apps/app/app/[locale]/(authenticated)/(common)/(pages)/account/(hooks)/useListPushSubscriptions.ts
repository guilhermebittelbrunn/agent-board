import type { PushSubscriptionsDTO } from "@repo/sdk/src/types";
import { useAuthorizedQuery } from "@/shared/hooks/useAuthorizedQuery";
import { apiClient } from "@/shared/lib/client";
import { queryKeys } from "@/shared/lib/queryKeys";

export async function fetchPushSubscriptionList(): Promise<PushSubscriptionsDTO> {
    return await apiClient.pushSubscription.list();
}

/** The person's own devices and the key the browser subscribes with. */
export function useListPushSubscriptions() {
    return useAuthorizedQuery({
        queryKey: queryKeys.pushSubscriptions.list(),
        queryFn: fetchPushSubscriptionList,
    });
}
