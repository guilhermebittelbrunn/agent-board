import type { RepositoryVerificationDTO } from "@repo/sdk/src/types";
import { useAuthorizedQuery } from "@/shared/hooks/useAuthorizedQuery";
import { apiClient } from "@/shared/lib/client";
import { queryKeys } from "@/shared/lib/queryKeys";

export async function fetchRepositoryVerification(
    repository: string | null
): Promise<RepositoryVerificationDTO | undefined> {
    if (!repository) {
        return;
    }
    return await apiClient.repoSetup.verify(repository);
}

export function useVerifyRepository(repository: string | null) {
    const { data, isLoading, error, refetch, isFetching } = useAuthorizedQuery({
        queryKey: queryKeys.boards.setupVerify(repository ?? ""),
        queryFn: () => fetchRepositoryVerification(repository),
        enabled: Boolean(repository),
        staleTime: 0,
        retry: false,
    });

    return { data, isLoading, error, refetch, isFetching };
}
