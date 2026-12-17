import {
    DEFAULT_FLOW_METRICS_PERIOD,
    isFlowMetricsPeriod,
} from "@repo/kanban-contract";
import {
    dehydrate,
    HydrationBoundary,
    QueryClient,
} from "@tanstack/react-query";
import { getServerApiClient } from "@/lib/server/apiServerClient";
import { resolvePreferredTimeZone } from "@/lib/server/displayTimeZone";
import { notFoundIfMissing } from "@/lib/server/notFoundIfMissing";
import { panelPageMetadata } from "@/lib/server/panelMetadata";
import { FALLBACK_DISPLAY_TIME_ZONE } from "@/shared/lib/displayTimeZone";
import { queryKeys } from "@/shared/lib/queryKeys";
import { BoardMetricsClient } from "./BoardMetricsClient";

export const generateMetadata = panelPageMetadata("/boards/[id]/metrics");

type BoardMetricsPageProps = {
    params: Promise<{ id: string }>;
    searchParams: Promise<{ period?: string }>;
};

export default async function BoardMetricsPage({
    params,
    searchParams,
}: BoardMetricsPageProps) {
    const [{ id }, { period: requestedPeriod }] = await Promise.all([
        params,
        searchParams,
    ]);
    const requested = Number(requestedPeriod);
    const period = isFlowMetricsPeriod(requested)
        ? requested
        : DEFAULT_FLOW_METRICS_PERIOD;
    const timeZone =
        (await resolvePreferredTimeZone()) ?? FALLBACK_DISPLAY_TIME_ZONE;
    const queryClient = new QueryClient();

    if (id) {
        const client = await getServerApiClient();
        if (client) {
            await Promise.all([
                queryClient.prefetchQuery({
                    queryKey: queryKeys.boards.detail(id),
                    queryFn: () => client.board.findById(id),
                }),
                queryClient.prefetchQuery({
                    queryKey: queryKeys.boards.metrics(id, period, timeZone),
                    queryFn: () =>
                        client.boardMetrics.find(id, { period, timeZone }),
                }),
            ]);
        }
    }

    notFoundIfMissing(queryClient, queryKeys.boards.detail(id));

    return (
        <HydrationBoundary state={dehydrate(queryClient)}>
            <BoardMetricsClient />
        </HydrationBoundary>
    );
}
