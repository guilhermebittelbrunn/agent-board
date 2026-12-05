import type { CardRunDTO, RunSessionDTO } from "@repo/sdk/src/types";
import { useAuthorizedQuery } from "@/shared/hooks/useAuthorizedQuery";
import { apiClient } from "@/shared/lib/client";
import { queryKeys } from "@/shared/lib/queryKeys";
import { runSessionRefetchInterval } from "../(components)/runSessionRefetch";

export async function findCardRunSessionById(
    boardId: string | undefined,
    slug: string | undefined,
    runId: string | undefined
): Promise<RunSessionDTO | undefined> {
    if (!(boardId && slug && runId)) {
        return;
    }
    return await apiClient.boardCard.findRunSession(boardId, slug, runId);
}

export function useFindCardRunSessionById(
    boardId: string | undefined,
    slug: string | undefined,
    runId: string | undefined,
    run: Pick<CardRunDTO, "status" | "finishedAt">
) {
    const { data, isLoading, error } = useAuthorizedQuery({
        queryKey: queryKeys.boards.cardRunSession(
            boardId ?? "",
            slug ?? "",
            runId ?? ""
        ),
        queryFn: () => findCardRunSessionById(boardId, slug, runId),
        enabled: Boolean(boardId && slug && runId),
        refetchInterval: (query) =>
            runSessionRefetchInterval(run, query.state.data, Date.now()),
        refetchIntervalInBackground: false,
    });

    return { data, isLoading, error };
}
