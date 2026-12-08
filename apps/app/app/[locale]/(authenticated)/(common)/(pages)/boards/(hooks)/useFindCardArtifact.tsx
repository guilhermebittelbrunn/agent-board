import type { CardArtifactContentDTO } from "@repo/sdk/src/types";
import { useAuthorizedQuery } from "@/shared/hooks/useAuthorizedQuery";
import { apiClient } from "@/shared/lib/client";
import { queryKeys } from "@/shared/lib/queryKeys";

/** Reads from GitHub, so it is never prefetched on the server: the reader opens it on demand. */
export async function findCardArtifact(
    boardId: string | undefined,
    slug: string | undefined,
    eventId: string | undefined,
    path: string | null
): Promise<CardArtifactContentDTO | undefined> {
    if (!(boardId && slug && eventId)) {
        return;
    }
    return await apiClient.boardCard.findArtifact(
        boardId,
        slug,
        eventId,
        path ? { path } : {}
    );
}

/** A commit never changes, so what was read stays valid for the session. */
export function useFindCardArtifact(
    boardId: string | undefined,
    slug: string | undefined,
    eventId: string | undefined,
    path: string | null
) {
    const { data, isLoading, error } = useAuthorizedQuery({
        queryKey: queryKeys.boards.cardArtifact(
            boardId ?? "",
            slug ?? "",
            eventId ?? "",
            path
        ),
        queryFn: () => findCardArtifact(boardId, slug, eventId, path),
        enabled: Boolean(boardId && slug && eventId),
        staleTime: Number.POSITIVE_INFINITY,
        retry: false,
    });

    return { data, isLoading, error };
}
