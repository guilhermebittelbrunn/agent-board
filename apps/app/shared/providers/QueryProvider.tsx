"use client";

import {
    focusManager,
    QueryClient,
    QueryClientProvider,
} from "@tanstack/react-query";
import { type ReactNode, useEffect, useState } from "react";
import { createActivityFocusListener } from "@/shared/lib/activityFocus";
import { queryKeys } from "@/shared/lib/queryKeys";

const STALE_TIME_MS = 60_000; // 1 minute — avoids refetching on every mount
const GC_TIME_MS = 300_000; // 5 minutes
const MAX_QUERY_RETRIES = 1;

type QueryProviderProps = {
    children: ReactNode;
};

export function QueryProvider({ children }: QueryProviderProps) {
    const [client] = useState(() => {
        const queryClient = new QueryClient({
            defaultOptions: {
                queries: {
                    staleTime: STALE_TIME_MS,
                    gcTime: GC_TIME_MS,
                    retry: MAX_QUERY_RETRIES,
                    refetchOnWindowFocus: false,
                },
            },
        });
        // A cursor is only written, never observed, so the default gc would drop it five
        // minutes after its first write and the next poll would read every card again.
        queryClient.setQueryDefaults(queryKeys.boards.cardsCursors(), {
            gcTime: Number.POSITIVE_INFINITY,
        });
        return queryClient;
    });

    useEffect(() => {
        focusManager.setEventListener(createActivityFocusListener());
    }, []);

    return (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
}
