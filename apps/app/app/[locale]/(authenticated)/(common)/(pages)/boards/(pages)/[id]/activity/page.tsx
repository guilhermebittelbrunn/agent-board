import {
    dehydrate,
    HydrationBoundary,
    QueryClient,
} from "@tanstack/react-query";
import { getServerApiClient } from "@/lib/server/apiServerClient";
import { notFoundIfMissing } from "@/lib/server/notFoundIfMissing";
import { panelPageMetadata } from "@/lib/server/panelMetadata";
import { queryKeys } from "@/shared/lib/queryKeys";
import { BOARD_ACTIVITY_PAGE_SIZE } from "../../../(hooks)/useListBoardActivity";
import { BoardActivityClient } from "./BoardActivityClient";

export const generateMetadata = panelPageMetadata("/boards/[id]/activity");

type BoardActivityPageProps = {
    params: Promise<{ id: string }>;
};

export default async function BoardActivityPage({
    params,
}: BoardActivityPageProps) {
    const { id } = await params;
    const queryClient = new QueryClient();

    if (id) {
        const client = await getServerApiClient();
        if (client) {
            await Promise.all([
                queryClient.prefetchQuery({
                    queryKey: queryKeys.boards.detail(id),
                    queryFn: () => client.board.findById(id),
                }),
                queryClient.prefetchInfiniteQuery({
                    queryKey: queryKeys.boards.activity(id),
                    queryFn: ({ pageParam }: { pageParam: string | null }) =>
                        client.boardActivity.list(id, {
                            limit: BOARD_ACTIVITY_PAGE_SIZE,
                            cursor: pageParam,
                        }),
                    initialPageParam: null as string | null,
                }),
            ]);
        }
    }

    notFoundIfMissing(queryClient, queryKeys.boards.detail(id));

    return (
        <HydrationBoundary state={dehydrate(queryClient)}>
            <BoardActivityClient />
        </HydrationBoundary>
    );
}
