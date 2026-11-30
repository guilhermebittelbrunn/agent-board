import type { DiscoveryDetailDTO } from "@repo/sdk/src/types";
import { useAuthorizedQuery } from "@/shared/hooks/useAuthorizedQuery";
import { apiClient } from "@/shared/lib/client";
import { queryKeys } from "@/shared/lib/queryKeys";
import {
    activeDiscoveryRefetchInterval,
    activeDiscoveryRefetchOnFocus,
} from "../(components)/discoveryRefetch";

export async function findBoardDiscoveryById(
    boardId: string | undefined,
    discoveryId: string | undefined
): Promise<DiscoveryDetailDTO | undefined> {
    if (!(boardId && discoveryId)) {
        return;
    }
    return await apiClient.boardDiscovery.findById(boardId, discoveryId);
}

export function useFindBoardDiscoveryById(
    boardId: string | undefined,
    discoveryId: string | undefined
) {
    const { data, isLoading, error, refetch } = useAuthorizedQuery({
        queryKey: queryKeys.boards.discovery(boardId ?? "", discoveryId ?? ""),
        queryFn: () => findBoardDiscoveryById(boardId, discoveryId),
        enabled: Boolean(boardId && discoveryId),
        refetchInterval: (query) =>
            activeDiscoveryRefetchInterval(query.state.data),
        refetchIntervalInBackground: false,
        refetchOnWindowFocus: (query) =>
            activeDiscoveryRefetchOnFocus(query.state.data),
    });

    return { data, isLoading, error, refetch };
}
