import type { BoardExecutorOptionsDTO } from "@repo/sdk/src/types";
import { useAuthorizedQuery } from "@/shared/hooks/useAuthorizedQuery";
import { apiClient } from "@/shared/lib/client";
import { queryKeys } from "@/shared/lib/queryKeys";

export async function findBoardExecutorOptions(
    boardId: string | undefined
): Promise<BoardExecutorOptionsDTO | undefined> {
    if (!boardId) {
        return;
    }
    return await apiClient.boardExecutorOptions.find(boardId);
}

/** Read when a dialog or form opens; the options depend on which runners are online right now. */
export function useFindBoardExecutorOptions(
    boardId: string | undefined,
    { enabled }: { enabled: boolean }
) {
    const { data, isLoading, error, refetch } = useAuthorizedQuery({
        queryKey: queryKeys.boards.executorOptions(boardId ?? ""),
        queryFn: () => findBoardExecutorOptions(boardId),
        enabled: Boolean(boardId) && enabled,
        staleTime: 0,
        gcTime: 0,
    });

    return { data, isLoading, error, refetch };
}
