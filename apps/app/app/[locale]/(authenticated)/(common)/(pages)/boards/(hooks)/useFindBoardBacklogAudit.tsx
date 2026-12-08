import type { BacklogAuditDTO } from "@repo/sdk/src/types";
import { useAuthorizedQuery } from "@/shared/hooks/useAuthorizedQuery";
import { apiClient } from "@/shared/lib/client";
import { queryKeys } from "@/shared/lib/queryKeys";
import { backlogAuditRefetchInterval } from "../(components)/backlogAuditRefetch";

export async function findBoardBacklogAudit(
    boardId: string | undefined
): Promise<BacklogAuditDTO | null> {
    if (!boardId) {
        return null;
    }
    return await apiClient.boardBacklogAudit.findLatest(boardId);
}

export function useFindBoardBacklogAudit(
    boardId: string | undefined,
    enabled: boolean
) {
    const { data, isLoading, error } = useAuthorizedQuery({
        queryKey: queryKeys.boards.backlogAudit(boardId ?? ""),
        queryFn: () => findBoardBacklogAudit(boardId),
        enabled: Boolean(boardId) && enabled,
        refetchInterval: (query) =>
            backlogAuditRefetchInterval(query.state.data),
        refetchIntervalInBackground: false,
    });

    return { data: data ?? null, isLoading, error };
}
