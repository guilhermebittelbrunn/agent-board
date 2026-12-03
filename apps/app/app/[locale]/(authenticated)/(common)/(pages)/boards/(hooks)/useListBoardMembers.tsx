import type { BoardMemberDTO } from "@repo/sdk/src/types";
import { useAuthorizedQuery } from "@/shared/hooks/useAuthorizedQuery";
import { apiClient } from "@/shared/lib/client";
import { queryKeys } from "@/shared/lib/queryKeys";

export async function fetchBoardMembers(
    boardId: string | undefined
): Promise<BoardMemberDTO[] | undefined> {
    if (!boardId) {
        return;
    }
    return await apiClient.boardMember.list(boardId);
}

export function useListBoardMembers(boardId: string | undefined) {
    const { data, isPending, error, refetch, isFetching } = useAuthorizedQuery({
        queryKey: queryKeys.boards.members(boardId ?? ""),
        queryFn: () => fetchBoardMembers(boardId),
        enabled: Boolean(boardId),
    });

    // The query stays disabled until the SDK holds the token, and a disabled query is not
    // "loading": reporting only isLoading would mount the invite form, then swap it for the
    // spinner (dropping what was typed) once the request starts.
    return {
        data: data ?? [],
        isLoading: isPending,
        error,
        refetch,
        isFetching,
    };
}
