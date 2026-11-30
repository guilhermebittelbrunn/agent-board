import type { DiscoveryDTO } from "@repo/sdk/src/types";
import { useAuthorizedQuery } from "@/shared/hooks/useAuthorizedQuery";
import { apiClient } from "@/shared/lib/client";
import { queryKeys } from "@/shared/lib/queryKeys";
import {
    activeDiscoveryRefetchInterval,
    activeDiscoveryRefetchOnFocus,
} from "../(components)/discoveryRefetch";

export async function fetchBoardDiscoveryList(
    boardId: string | undefined
): Promise<DiscoveryDTO[] | undefined> {
    if (!boardId) {
        return;
    }
    return await apiClient.boardDiscovery.list(boardId);
}

export function useListBoardDiscoveries(boardId: string | undefined) {
    const { data, isLoading, error, refetch, isFetching } = useAuthorizedQuery({
        queryKey: queryKeys.boards.discoveries(boardId ?? ""),
        queryFn: () => fetchBoardDiscoveryList(boardId),
        enabled: Boolean(boardId),
        refetchInterval: (query) =>
            activeDiscoveryRefetchInterval(query.state.data),
        refetchIntervalInBackground: false,
        refetchOnWindowFocus: (query) =>
            activeDiscoveryRefetchOnFocus(query.state.data),
    });

    return { data: data ?? [], isLoading, error, refetch, isFetching };
}
