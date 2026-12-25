import type { BoardChatWebhookDTO } from "@repo/sdk/src/types";
import { useAuthorizedQuery } from "@/shared/hooks/useAuthorizedQuery";
import { apiClient } from "@/shared/lib/client";
import { queryKeys } from "@/shared/lib/queryKeys";

export async function findBoardChatWebhook(
    boardId: string | undefined
): Promise<BoardChatWebhookDTO | undefined> {
    if (!boardId) {
        return;
    }
    return await apiClient.boardChatWebhook.find(boardId);
}

export function useFindBoardChatWebhook(boardId: string | undefined) {
    const { data, isLoading, error, refetch, isFetching } = useAuthorizedQuery({
        queryKey: queryKeys.boards.chatWebhook(boardId ?? ""),
        queryFn: () => findBoardChatWebhook(boardId),
        enabled: Boolean(boardId),
    });

    return { data, isLoading, error, refetch, isFetching };
}
