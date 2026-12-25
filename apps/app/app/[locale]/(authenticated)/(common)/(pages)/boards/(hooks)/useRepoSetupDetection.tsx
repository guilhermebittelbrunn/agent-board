import type { RepoSetupDetectionDTO } from "@repo/sdk/src/types";
import { useAuthorizedQuery } from "@/shared/hooks/useAuthorizedQuery";
import { apiClient } from "@/shared/lib/client";
import { queryKeys } from "@/shared/lib/queryKeys";

export async function fetchRepoSetupDetection(
    repository: string | null
): Promise<RepoSetupDetectionDTO | undefined> {
    if (!repository) {
        return;
    }
    return await apiClient.repoSetup.detect(repository);
}

export function useRepoSetupDetection(repository: string | null) {
    const { data, isLoading, error, isFetching, refetch } = useAuthorizedQuery({
        queryKey: queryKeys.boards.setupDetection(repository ?? ""),
        queryFn: () => fetchRepoSetupDetection(repository),
        enabled: Boolean(repository),
        staleTime: 0,
        retry: false,
    });

    return { data, isLoading, error, isFetching, refetch };
}
