import {
    dehydrate,
    HydrationBoundary,
    QueryClient,
} from "@tanstack/react-query";
import { getServerApiClient } from "@/lib/server/apiServerClient";
import { resolveMachineSystem } from "@/lib/server/machineSystem";
import { notFoundIfMissing } from "@/lib/server/notFoundIfMissing";
import { panelPageMetadata } from "@/lib/server/panelMetadata";
import { queryKeys } from "@/shared/lib/queryKeys";
import { BoardSettingsClient } from "./BoardSettingsClient";

export const generateMetadata = panelPageMetadata("/boards/[id]/settings");

type BoardSettingsPageProps = {
    params: Promise<{ id: string }>;
};

export default async function BoardSettingsPage({
    params,
}: BoardSettingsPageProps) {
    const { id } = await params;
    const queryClient = new QueryClient();
    const initialSystem = await resolveMachineSystem();

    if (id) {
        const client = await getServerApiClient();
        if (client) {
            await Promise.all([
                queryClient.prefetchQuery({
                    queryKey: queryKeys.boards.detail(id),
                    queryFn: () => client.board.findById(id),
                }),
                queryClient.prefetchQuery({
                    queryKey: queryKeys.runners.list(),
                    queryFn: () => client.runner.list(),
                }),
                queryClient.prefetchQuery({
                    queryKey: queryKeys.boards.credentials(id),
                    queryFn: () => client.boardCredential.list(id),
                }),
            ]);
        }
    }

    notFoundIfMissing(queryClient, queryKeys.boards.detail(id));

    return (
        <HydrationBoundary state={dehydrate(queryClient)}>
            <BoardSettingsClient initialSystem={initialSystem} />
        </HydrationBoundary>
    );
}
