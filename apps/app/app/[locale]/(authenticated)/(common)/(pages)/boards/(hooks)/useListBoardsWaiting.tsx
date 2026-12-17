import type { BoardWaitingDTO } from "@repo/sdk/src/types";
import { useAuthorizedQuery } from "@/shared/hooks/useAuthorizedQuery";
import { apiClient } from "@/shared/lib/client";
import { queryKeys } from "@/shared/lib/queryKeys";

export function fetchBoardsWaiting(): Promise<BoardWaitingDTO[]> {
    return apiClient.board.listWaiting();
}

export function useListBoardsWaiting() {
    const { data, isLoading, error } = useAuthorizedQuery({
        queryKey: queryKeys.boards.waiting(),
        queryFn: fetchBoardsWaiting,
        staleTime: 0,
        refetchOnWindowFocus: true,
    });

    return { data: data ?? [], isLoading, error };
}
