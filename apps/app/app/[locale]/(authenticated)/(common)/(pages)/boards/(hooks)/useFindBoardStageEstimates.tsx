import type { BoardStageEstimatesDTO } from "@repo/sdk/src/types";
import { useAuthorizedQuery } from "@/shared/hooks/useAuthorizedQuery";
import { apiClient } from "@/shared/lib/client";
import { queryKeys } from "@/shared/lib/queryKeys";

const STAGE_ESTIMATES_STALE_MS = 300_000;

export async function findBoardStageEstimates(
    boardId: string | undefined
): Promise<BoardStageEstimatesDTO | undefined> {
    if (!boardId) {
        return;
    }
    return await apiClient.boardStageEstimates.find(boardId);
}

/** Read when the trigger dialog opens or a running cycle is on screen; never polled. */
export function useFindBoardStageEstimates(
    boardId: string | undefined,
    { enabled }: { enabled: boolean }
) {
    const { data, isLoading, error } = useAuthorizedQuery({
        queryKey: queryKeys.boards.stageEstimates(boardId ?? ""),
        queryFn: () => findBoardStageEstimates(boardId),
        enabled: Boolean(boardId) && enabled,
        staleTime: STAGE_ESTIMATES_STALE_MS,
    });

    return { data, isLoading, error };
}
