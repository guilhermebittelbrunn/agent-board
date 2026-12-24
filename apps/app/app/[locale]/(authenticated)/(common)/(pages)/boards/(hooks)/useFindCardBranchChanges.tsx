import type { CardBranchChangesDTO, CardDTO } from "@repo/sdk/src/types";
import { partialMatchKey } from "@tanstack/react-query";
import { useAuthorizedQuery } from "@/shared/hooks/useAuthorizedQuery";
import { apiClient } from "@/shared/lib/client";
import { queryKeys } from "@/shared/lib/queryKeys";
import { branchChangesVersion } from "../(components)/branchChangesOf";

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
    card: Pick<CardDTO, "slug" | "pullRequest" | "activeRunId">,
    enabled = true
) {
    const { slug } = card;
    const queryKey = queryKeys.boards.cardBranchChanges(
        boardId ?? "",
        slug,
        branchChangesVersion(card)
    );
    const { data, isLoading, isFetching, isPlaceholderData, error, refetch } =
        useAuthorizedQuery({
            queryKey,
            queryFn: () => findCardBranchChanges(boardId, slug),
            enabled: enabled && Boolean(boardId && slug),
            retry: false,
            // Keeps the warning on screen while a new version is read, never across cards.
            placeholderData: (previous, previousQuery) =>
                enabled &&
                previousQuery &&
                partialMatchKey(previousQuery.queryKey, queryKey.slice(0, -1))
                    ? previous
                    : undefined,
        });

    return { data, isLoading, isFetching, isPlaceholderData, error, refetch };
}
