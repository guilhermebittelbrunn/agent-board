import type { RunnerQueueDTO } from "@repo/sdk/src/types";
import { useAuthorizedQuery } from "@/shared/hooks/useAuthorizedQuery";
import { apiClient } from "@/shared/lib/client";
import { queryKeys } from "@/shared/lib/queryKeys";

const POLL_MS = 15_000;

export async function fetchRunnerQueue(): Promise<RunnerQueueDTO> {
    return await apiClient.runner.queue();
}

/** The signed-in person's runs waiting for a runner; polls because a runner takes them on its own. */
export function useListRunnerQueue() {
    return useAuthorizedQuery({
        queryKey: queryKeys.runners.queue(),
        queryFn: fetchRunnerQueue,
        refetchInterval: POLL_MS,
        refetchIntervalInBackground: false,
    });
}
