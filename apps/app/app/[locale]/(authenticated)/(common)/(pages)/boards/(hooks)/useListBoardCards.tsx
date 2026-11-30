import type { CardDTO, CardListCursor } from "@repo/sdk/src/types";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useAuthorizedQuery } from "@/shared/hooks/useAuthorizedQuery";
import { apiClient } from "@/shared/lib/client";
import { queryKeys } from "@/shared/lib/queryKeys";
import {
    activeRunRefetchInterval,
    activeRunRefetchOnFocus,
} from "../(components)/hasActiveRun";
import { mergeCardChanges } from "../(components)/mergeCardChanges";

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
    return mergeCardChanges(cached, changes);
}

export function useListBoardCards(boardId: string | undefined) {
    const queryClient = useQueryClient();
    const { data, isLoading, error, refetch, isFetching } = useAuthorizedQuery({
        queryKey: queryKeys.boards.cards(boardId ?? ""),
        queryFn: () => fetchBoardCards(boardId, queryClient),
        enabled: Boolean(boardId),
        refetchInterval: (query) => activeRunRefetchInterval(query.state.data),
        refetchIntervalInBackground: false,
        refetchOnWindowFocus: (query) =>
            activeRunRefetchOnFocus(query.state.data),
    });

    return { data: data ?? [], isLoading, error, refetch, isFetching };
}
