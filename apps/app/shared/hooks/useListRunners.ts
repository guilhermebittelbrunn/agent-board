import type { RunnerDTO } from "@repo/sdk/src/types";
import { useAuthorizedQuery } from "@/shared/hooks/useAuthorizedQuery";
import { apiClient } from "@/shared/lib/client";
import { queryKeys } from "@/shared/lib/queryKeys";

const POLL_MS = 15_000;

export async function fetchRunnerList(): Promise<RunnerDTO[]> {
    return await apiClient.runner.list();
}

type UseListRunnersOptions = {
    poll: boolean;
    /** Defaults to 15 s, for a screen waiting on a runner; the navbar badge polls slower. */
    intervalMs?: number;
    /** Whether a return to the tab refetches at once. Defaults to `poll`. */
    refetchOnFocus?: boolean;
};

/**
 * The signed-in person's runners. `poll` refreshes the list while something is about to
 * change on its own: a code waiting for a runner, or a runner busy with a stage.
 */
export function useListRunners({
    poll,
    intervalMs = POLL_MS,
    refetchOnFocus = poll,
}: UseListRunnersOptions) {
    const { data, isLoading, isSuccess, error, refetch, isFetching } =
        useAuthorizedQuery({
            queryKey: queryKeys.runners.list(),
            queryFn: fetchRunnerList,
            refetchInterval: poll ? intervalMs : false,
            refetchIntervalInBackground: false,
            refetchOnWindowFocus: refetchOnFocus ? "always" : false,
        });

    return {
        data: data ?? [],
        isLoading,
        isSuccess,
        error,
        refetch,
        isFetching,
    };
}
