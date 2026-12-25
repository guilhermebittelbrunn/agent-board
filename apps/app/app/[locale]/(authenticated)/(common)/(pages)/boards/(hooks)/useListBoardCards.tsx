import type {
    BoardViewDTO,
    CardDTO,
    CardListCursor,
} from "@repo/sdk/src/types";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useAuthorizedQuery } from "@/shared/hooks/useAuthorizedQuery";
import { apiClient } from "@/shared/lib/client";
import { queryKeys } from "@/shared/lib/queryKeys";
import {
    activeRunRefetchInterval,
    activeRunRefetchOnFocus,
} from "../(components)/hasActiveRun";
import {
    applyLiveActivity,
    mergeCardChanges,
} from "../(components)/mergeCardChanges";

/** The list answers the board's pause on every read, so an open board learns of it without reading the board again. */
function syncDispatchPause(
    boardId: string,
    dispatchPause: BoardViewDTO["dispatchPause"] | undefined,
    queryClient: QueryClient
) {
    if (dispatchPause === undefined) {
        return;
    }
    const detailKey = queryKeys.boards.detail(boardId);
    const board = queryClient.getQueryData<BoardViewDTO>(detailKey);
    if (!board || board.dispatchPause?.pausedAt === dispatchPause?.pausedAt) {
        return;
    }
    queryClient.setQueryData<BoardViewDTO>(detailKey, {
        ...board,
        dispatchPause,
    });
}

/**
 * Reads only what changed since the cards the screen holds: nothing when the board revision
 * is the same, the changed and removed cards otherwise, every card without a cursor.
 */
export async function fetchBoardCards(
    boardId: string | undefined,
    queryClient: QueryClient
): Promise<CardDTO[] | undefined> {
    if (!boardId) {
        return;
    }
    const cached = queryClient.getQueryData<CardDTO[]>(
        queryKeys.boards.cards(boardId)
    );
    const cursor = cached
        ? queryClient.getQueryData<CardListCursor>(
              queryKeys.boards.cardsCursor(boardId)
          )
        : undefined;
    const changes = await apiClient.boardCard.listChanges(
        boardId,
        cursor ?? null
    );
    queryClient.setQueryData<CardListCursor>(
        queryKeys.boards.cardsCursor(boardId),
        { revision: changes.meta.revision, since: changes.meta.at }
    );
    syncDispatchPause(boardId, changes.meta.dispatchPause, queryClient);
    return applyLiveActivity(
        mergeCardChanges(cached, changes),
        changes.meta.liveActivity
    );
}

export function useListBoardCards(boardId: string | undefined) {
    const queryClient = useQueryClient();
    const { data, isLoading, isPending, error, refetch, isFetching } =
        useAuthorizedQuery({
            queryKey: queryKeys.boards.cards(boardId ?? ""),
            queryFn: () => fetchBoardCards(boardId, queryClient),
            enabled: Boolean(boardId),
            refetchInterval: (query) =>
                activeRunRefetchInterval(query.state.data),
            refetchIntervalInBackground: false,
            refetchOnWindowFocus: (query) =>
                activeRunRefetchOnFocus(query.state.data),
        });

    return {
        data: data ?? [],
        isLoading,
        isPending,
        error,
        refetch,
        isFetching,
    };
}
