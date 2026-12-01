import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { listMock } = vi.hoisted(() => ({ listMock: vi.fn() }));

vi.mock("@/shared/lib/client", () => ({
    apiClient: {
        runner: { list: (...args: unknown[]) => listMock(...args) },
    },
}));
vi.mock("@/shared/providers/ApiAuthProvider", () => ({
    useSdkAuthorized: () => true,
}));

const { useListRunners } = await import("@/shared/hooks/useListRunners");
const { queryKeys } = await import("@/shared/lib/queryKeys");

const DEFAULT_POLL_MS = 15_000;
const NAVBAR_POLL_MS = 120_000;

let queryClient: QueryClient;

function wrapper({ children }: { children: ReactNode }) {
    return (
        <QueryClientProvider client={queryClient}>
            {children}
        </QueryClientProvider>
    );
}

function observerOptions() {
    const query = queryClient
        .getQueryCache()
        .find({ queryKey: queryKeys.runners.list() });
    return query?.observers[0]?.options;
}

beforeEach(() => {
    queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    listMock.mockReset();
    listMock.mockResolvedValue([{ id: "r1", name: "qa-runner" }]);
});

describe("useListRunners", () => {
    it("polls every 15 s by default when asked to poll", async () => {
        const { result } = renderHook(() => useListRunners({ poll: true }), {
            wrapper,
        });

        await waitFor(() => expect(result.current.isSuccess).toBe(true));
        expect(result.current.data).toEqual([{ id: "r1", name: "qa-runner" }]);
        expect(observerOptions()?.refetchInterval).toBe(DEFAULT_POLL_MS);
        expect(observerOptions()?.refetchIntervalInBackground).toBe(false);
        expect(observerOptions()?.refetchOnWindowFocus).toBe("always");
    });

    it("uses the interval the caller passes", async () => {
        const { result } = renderHook(
            () =>
                useListRunners({
                    poll: true,
                    intervalMs: NAVBAR_POLL_MS,
                    refetchOnFocus: false,
                }),
            { wrapper }
        );

        await waitFor(() => expect(result.current.isSuccess).toBe(true));
        expect(observerOptions()?.refetchInterval).toBe(NAVBAR_POLL_MS);
        expect(observerOptions()?.refetchOnWindowFocus).toBe(false);
    });

    it("reads once and does not poll without poll", async () => {
        const { result } = renderHook(() => useListRunners({ poll: false }), {
            wrapper,
        });

        await waitFor(() => expect(result.current.isSuccess).toBe(true));
        expect(listMock).toHaveBeenCalledTimes(1);
        expect(observerOptions()?.refetchInterval).toBe(false);
        expect(observerOptions()?.refetchOnWindowFocus).toBe(false);
    });

    it("returns an empty list before the first answer", () => {
        listMock.mockReturnValue(new Promise(() => null));
        const { result } = renderHook(() => useListRunners({ poll: false }), {
            wrapper,
        });

        expect(result.current.data).toEqual([]);
        expect(result.current.isSuccess).toBe(false);
    });
});
