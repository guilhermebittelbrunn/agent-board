import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { listWaitingMock } = vi.hoisted(() => ({ listWaitingMock: vi.fn() }));

vi.mock("@/shared/lib/client", () => ({
    apiClient: {
        board: {
            listWaiting: (...args: unknown[]) => listWaitingMock(...args),
        },
    },
}));
vi.mock("@/shared/providers/ApiAuthProvider", () => ({
    useSdkAuthorized: () => true,
}));

const { useListBoardsWaiting } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useListBoardsWaiting"
);
const { queryKeys } = await import("@/shared/lib/queryKeys");

const COUNTS = [
    { boardId: "b1", waitingInput: 1, failed: 0, awaitingPullRequest: 0 },
];

let queryClient: QueryClient;

function wrapper({ children }: { children: ReactNode }) {
    return (
        <QueryClientProvider client={queryClient}>
            {children}
        </QueryClientProvider>
    );
}

beforeEach(() => {
    queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    listWaitingMock.mockReset().mockResolvedValue(COUNTS);
});

describe("useListBoardsWaiting", () => {
    it("reads the counts through the SDK and stores them under the waiting key", async () => {
        const { result } = renderHook(() => useListBoardsWaiting(), {
            wrapper,
        });

        await waitFor(() => expect(result.current.data).toEqual(COUNTS));
        expect(queryClient.getQueryData(queryKeys.boards.waiting())).toEqual(
            COUNTS
        );
    });

    it("rereads on mount and on focus, without polling", async () => {
        const { result } = renderHook(() => useListBoardsWaiting(), {
            wrapper,
        });
        await waitFor(() => expect(result.current.data).toEqual(COUNTS));

        const options = queryClient
            .getQueryCache()
            .find({ queryKey: queryKeys.boards.waiting() })
            ?.observers[0]?.options;
        expect(options?.staleTime).toBe(0);
        expect(options?.refetchOnWindowFocus).toBe(true);
        expect(options?.refetchInterval).toBeUndefined();
    });
});
