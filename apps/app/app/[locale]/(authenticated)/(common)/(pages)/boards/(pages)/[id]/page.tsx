import {
    dehydrate,
    HydrationBoundary,
    QueryClient,
} from "@tanstack/react-query";
import { getServerApiClient } from "@/lib/server/apiServerClient";
import { resolvePreferredBoardView } from "@/lib/server/boardViewMode";
import { notFoundIfMissing } from "@/lib/server/notFoundIfMissing";
import { panelPageMetadata } from "@/lib/server/panelMetadata";
import { queryKeys } from "@/shared/lib/queryKeys";
import { applyLiveActivity } from "../../(components)/mergeCardChanges";
import { BoardClient } from "./BoardClient";

export const generateMetadata = panelPageMetadata("/boards/[id]");

type BoardPageProps = {
    params: Promise<{ id: string }>;
};

export default async function BoardPage({ params }: BoardPageProps) {
    const { id } = await params;
    const queryClient = new QueryClient();
    const initialView = await resolvePreferredBoardView();

    if (id) {
        const client = await getServerApiClient();
        if (client) {
            await Promise.all([
                queryClient.prefetchQuery({
                    queryKey: queryKeys.boards.detail(id),
                    queryFn: () => client.board.findById(id),
                }),
                queryClient.prefetchQuery({
                    queryKey: queryKeys.boards.cards(id),
                    queryFn: async () => {
                        const changes = await client.boardCard.listChanges(
                            id,
                            null
                        );
                        queryClient.setQueryData(
                            queryKeys.boards.cardsCursor(id),
                            {
                                revision: changes.meta.revision,
                                since: changes.meta.at,
                            }
                        );
                        return applyLiveActivity(
                            changes.cards,
                            changes.meta.liveActivity
                        );
                    },
                }),
            ]);
        }
    }

    notFoundIfMissing(queryClient, queryKeys.boards.detail(id));

    return (
        <HydrationBoundary state={dehydrate(queryClient)}>
            <BoardClient initialView={initialView} />
        </HydrationBoundary>
    );
}
