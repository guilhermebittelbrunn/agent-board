import type { CardRunDTO } from "@repo/sdk/src/types";
import { useAuthorizedQuery } from "@/shared/hooks/useAuthorizedQuery";
import { apiClient } from "@/shared/lib/client";
import { queryKeys } from "@/shared/lib/queryKeys";

export async function fetchCardRuns(
    boardId: string | undefined,
    slug: string | undefined
): Promise<CardRunDTO[] | undefined> {
    if (!(boardId && slug)) {
        return;
    }
    return await apiClient.boardCard.listRuns(boardId, slug);
}

export function useListCardRuns(
    boardId: string | undefined,
    slug: string | undefined
) {
    const { data, isLoading, error } = useAuthorizedQuery({
        queryKey: queryKeys.boards.cardRuns(boardId ?? "", slug ?? ""),
        queryFn: () => fetchCardRuns(boardId, slug),
        enabled: Boolean(boardId && slug),
    });

    return { data: data ?? [], isLoading, error };
}
