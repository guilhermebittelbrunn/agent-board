import {
    dehydrate,
    HydrationBoundary,
    QueryClient,
} from "@tanstack/react-query";
import { getServerApiClient } from "@/lib/server/apiServerClient";
import { panelPageMetadata } from "@/lib/server/panelMetadata";
import { queryKeys } from "@/shared/lib/queryKeys";
import { RunnerQueueClient } from "./RunnerQueueClient";

export const generateMetadata = panelPageMetadata("/runners/queue");

export default async function RunnerQueuePage() {
    const queryClient = new QueryClient();
    const client = await getServerApiClient();

    if (client) {
        await Promise.all([
            queryClient.prefetchQuery({
                queryKey: queryKeys.runners.queue(),
                queryFn: () => client.runner.queue(),
            }),
            queryClient.prefetchQuery({
                queryKey: queryKeys.runners.list(),
                queryFn: () => client.runner.list(),
            }),
        ]);
    }

    return (
        <HydrationBoundary state={dehydrate(queryClient)}>
            <RunnerQueueClient />
        </HydrationBoundary>
    );
}
