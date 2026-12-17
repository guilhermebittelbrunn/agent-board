import type { CardBranchChangesDTO } from "@repo/sdk/src/types";
import { useAuthorizedQuery } from "@/shared/hooks/useAuthorizedQuery";
import { apiClient } from "@/shared/lib/client";
import { queryKeys } from "@/shared/lib/queryKeys";

/** Reads GitHub on a stale entry, so it is never prefetched on the server. */
export async function findCardBranchChanges(
    boardId: string | undefined,
    slug: string | undefined
): Promise<CardBranchChangesDTO | undefined> {
    if (!(boardId && slug)) {
        return;
    }
    return await apiClient.boardCard.findBranchChanges(boardId, slug);
}

export function useFindCardBranchChanges(
    boardId: string | undefined,
    slug: string | undefined
) {
    const { data, isLoading, isFetching, error, refetch } = useAuthorizedQuery({
        queryKey: queryKeys.boards.cardBranchChanges(boardId ?? "", slug ?? ""),
        queryFn: () => findCardBranchChanges(boardId, slug),
        enabled: Boolean(boardId && slug),
        retry: false,
    });

    return { data, isLoading, isFetching, error, refetch };
}
