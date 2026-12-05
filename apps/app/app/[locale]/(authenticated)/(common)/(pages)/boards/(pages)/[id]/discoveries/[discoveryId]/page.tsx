import {
    dehydrate,
    HydrationBoundary,
    QueryClient,
} from "@tanstack/react-query";
import { getServerApiClient } from "@/lib/server/apiServerClient";
import { notFoundIfMissing } from "@/lib/server/notFoundIfMissing";
import { panelPageMetadata } from "@/lib/server/panelMetadata";
import { queryKeys } from "@/shared/lib/queryKeys";
import { DiscoveryDetailClient } from "./DiscoveryDetailClient";

export const generateMetadata = panelPageMetadata(
    "/boards/[id]/discoveries/[discoveryId]"
);

type DiscoveryDetailPageProps = {
    params: Promise<{ id: string; discoveryId: string }>;
};

export default async function DiscoveryDetailPage({
    params,
}: DiscoveryDetailPageProps) {
    const { id, discoveryId } = await params;
    const queryClient = new QueryClient();

    if (id && discoveryId) {
        const client = await getServerApiClient();
        if (client) {
            await Promise.all([
                queryClient.prefetchQuery({
                    queryKey: queryKeys.boards.detail(id),
                    queryFn: () => client.board.findById(id),
                }),
                queryClient.prefetchQuery({
                    queryKey: queryKeys.boards.discovery(id, discoveryId),
                    queryFn: () =>
                        client.boardDiscovery.findById(id, discoveryId),
                }),
            ]);
        }
    }

    notFoundIfMissing(
        queryClient,
        queryKeys.boards.detail(id),
        queryKeys.boards.discovery(id, discoveryId)
    );

    return (
        <HydrationBoundary state={dehydrate(queryClient)}>
            <DiscoveryDetailClient />
        </HydrationBoundary>
    );
}
