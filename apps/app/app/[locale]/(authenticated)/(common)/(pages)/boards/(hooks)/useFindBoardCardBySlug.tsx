import type { CardDTO } from "@repo/sdk/src/types";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useAuthorizedQuery } from "@/shared/hooks/useAuthorizedQuery";
import { apiClient } from "@/shared/lib/client";
import { queryKeys } from "@/shared/lib/queryKeys";
import {
    activeRunRefetchInterval,
    activeRunRefetchOnFocus,
} from "../(components)/hasActiveRun";

/** Sends the board revision of the card it holds, so an unchanged board costs no card read. */
export async function findBoardCardBySlug(
    boardId: string | undefined,
    slug: string | undefined,
    queryClient: QueryClient
): Promise<CardDTO | undefined> {
    if (!(boardId && slug)) {
        return;
    }
    const cached = queryClient.getQueryData<CardDTO>(
        queryKeys.boards.card(boardId, slug)
    );
    const revision = cached
        ? (queryClient.getQueryData<number | null>(
              queryKeys.boards.cardCursor(boardId, slug)
          ) ?? null)
        : null;
    const answer = await apiClient.boardCard.findBySlugIfChanged(
        boardId,
        slug,
        revision
    );
    queryClient.setQueryData<number | null>(
        queryKeys.boards.cardCursor(boardId, slug),
        answer.revision
    );
    return answer.card ?? cached;
}

export function useFindBoardCardBySlug(
    boardId: string | undefined,
    slug: string | undefined
) {
    const queryClient = useQueryClient();
    const { data, isLoading, error } = useAuthorizedQuery({
        queryKey: queryKeys.boards.card(boardId ?? "", slug ?? ""),
        queryFn: () => findBoardCardBySlug(boardId, slug, queryClient),
        enabled: Boolean(boardId && slug),
        refetchInterval: (query) => activeRunRefetchInterval(query.state.data),
        refetchIntervalInBackground: false,
        refetchOnWindowFocus: (query) =>
            activeRunRefetchOnFocus(query.state.data),
    });

    return { data, isLoading, error };
}
