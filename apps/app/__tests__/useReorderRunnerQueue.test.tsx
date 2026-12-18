import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { reorderQueueMock, errorAlertMock } = vi.hoisted(() => ({
    reorderQueueMock: vi.fn(),
    errorAlertMock: vi.fn(),
}));

vi.mock("@/shared/lib/client", () => ({
    apiClient: {
        runner: {
            reorderQueue: (...args: unknown[]) => reorderQueueMock(...args),
        },
    },
}));
vi.mock("@repo/design-system/hooks/useAlert", () => ({
    default: () => ({ errorAlert: errorAlertMock }),
}));

const { useReorderRunnerQueue } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/runners/queue/(hooks)/useReorderRunnerQueue"
);
const { queryKeys } = await import("@/shared/lib/queryKeys");

const item = (runId: string) => ({ runId }) as never;
const queue = (...ids: string[]) => ({
    waiting: ids.map(item),
    held: [],
});

let queryClient: QueryClient;

function wrapper({ children }: { children: ReactNode }) {
    return (
        <QueryClientProvider client={queryClient}>
            {children}
        </QueryClientProvider>
    );
}

const waitingIds = () =>
    queryClient
        .getQueryData<{ waiting: { runId: string }[] }>(
            queryKeys.runners.queue()
        )
        ?.waiting.map((entry) => entry.runId);

beforeEach(() => {
    queryClient = new QueryClient({
        defaultOptions: {
            queries: { retry: false },
            mutations: { retry: false },
        },
    });
    reorderQueueMock.mockReset();
    errorAlertMock.mockReset();
    queryClient.setQueryData(queryKeys.runners.queue(), queue("a", "b", "c"));
});

describe("useReorderRunnerQueue", () => {
    it("shows the new order in the cache before the save answers", async () => {
        const save: { resolve: (value: unknown) => void } = {
            resolve: vi.fn(),
        };
        reorderQueueMock.mockReturnValue(
            new Promise((resolve) => {
                save.resolve = resolve;
            })
        );
        const { result } = renderHook(() => useReorderRunnerQueue(), {
            wrapper,
        });

        act(() => result.current.mutate(["c", "a", "b"]));

        await waitFor(() => expect(waitingIds()).toEqual(["c", "a", "b"]));
        expect(reorderQueueMock).toHaveBeenCalledWith({
            runIds: ["c", "a", "b"],
        });

        await act(async () => save.resolve(queue("c", "a", "b")));
        await waitFor(() => expect(result.current.isSuccess).toBe(true));
        expect(waitingIds()).toEqual(["c", "a", "b"]);
    });

    it("puts the previous order back and alerts when the save is refused", async () => {
        reorderQueueMock.mockRejectedValue(new Error("refused"));
        const { result } = renderHook(() => useReorderRunnerQueue(), {
            wrapper,
        });

        act(() => result.current.mutate(["c", "a", "b"]));

        await waitFor(() => expect(result.current.isError).toBe(true));
        expect(errorAlertMock).toHaveBeenCalledTimes(1);
        expect(waitingIds()).toEqual(["a", "b", "c"]);
    });
});
