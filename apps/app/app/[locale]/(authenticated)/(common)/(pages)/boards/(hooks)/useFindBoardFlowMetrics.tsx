import type { FlowMetricsPeriod } from "@repo/kanban-contract";
import type { BoardFlowMetricsDTO } from "@repo/sdk/src/types";
import { useAuthorizedQuery } from "@/shared/hooks/useAuthorizedQuery";
import { apiClient } from "@/shared/lib/client";
import { queryKeys } from "@/shared/lib/queryKeys";

const FLOW_METRICS_STALE_MS = 300_000;

export async function findBoardFlowMetrics(
    boardId: string | undefined,
    period: FlowMetricsPeriod,
    timeZone: string
): Promise<BoardFlowMetricsDTO | undefined> {
    if (!boardId) {
        return;
    }
    return await apiClient.boardMetrics.find(boardId, { period, timeZone });
}

export function useFindBoardFlowMetrics(
    boardId: string | undefined,
    period: FlowMetricsPeriod,
    timeZone: string
) {
    const { data, isLoading, error } = useAuthorizedQuery({
        queryKey: queryKeys.boards.metrics(boardId ?? "", period, timeZone),
        queryFn: () => findBoardFlowMetrics(boardId, period, timeZone),
        enabled: Boolean(boardId),
        staleTime: FLOW_METRICS_STALE_MS,
    });

    return { data, isLoading, error };
}
