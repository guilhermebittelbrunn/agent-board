import type { BoardActivityDTO, PageDTO, PageQuery } from "@repo/sdk/src/types";
import { useMemo } from "react";
import { useAuthorizedInfiniteQuery } from "@/shared/hooks/useAuthorizedInfiniteQuery";
import { apiClient } from "@/shared/lib/client";
import { queryKeys } from "@/shared/lib/queryKeys";

export const BOARD_ACTIVITY_PAGE_SIZE = 20;

export function fetchBoardActivityList(
    boardId: string | undefined,
    query?: PageQuery
): Promise<PageDTO<BoardActivityDTO>> {
    if (!boardId) {
        return Promise.resolve({ items: [], nextCursor: null });
    }
    return apiClient.boardActivity.list(boardId, query);
}

export function useListBoardActivity(boardId: string | undefined) {
    const query = useAuthorizedInfiniteQuery({
        queryKey: queryKeys.boards.activity(boardId ?? ""),
        queryFn: ({ pageParam }: { pageParam: string | null }) =>
            fetchBoardActivityList(boardId, {
                limit: BOARD_ACTIVITY_PAGE_SIZE,
                cursor: pageParam,
            }),
        initialPageParam: null as string | null,
        getNextPageParam: (lastPage: PageDTO<BoardActivityDTO>) =>
            lastPage.nextCursor,
        enabled: Boolean(boardId),
    });

    const data = useMemo(
        () => query.data?.pages.flatMap((page) => page.items) ?? [],
        [query.data]
    );

    return {
        data,
        isLoading: query.isLoading,
        error: query.error,
        refetch: query.refetch,
        fetchNextPage: query.fetchNextPage,
        hasNextPage: query.hasNextPage,
        isFetchingNextPage: query.isFetchingNextPage,
    };
}
