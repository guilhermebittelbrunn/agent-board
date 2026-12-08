/** biome-ignore-all lint/style/noMagicNumbers: counts, durations and instants are the fixtures of these cases; naming each one would hide what the case proves. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { findMock } = vi.hoisted(() => ({ findMock: vi.fn() }));

vi.mock("@/shared/lib/client", () => ({
    apiClient: {
        boardMetrics: { find: (...args: unknown[]) => findMock(...args) },
    },
}));
vi.mock("@/shared/providers/ApiAuthProvider", () => ({
    useSdkAuthorized: () => true,
}));

const { useFindBoardFlowMetrics } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useFindBoardFlowMetrics"
);
const { queryKeys } = await import("@/shared/lib/queryKeys");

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
    findMock.mockReset();
});

describe("useFindBoardFlowMetrics", () => {
    it("reads the board's numbers for the period and zone under their own key", async () => {
        findMock.mockResolvedValue({ period: 30 });

        const { result } = renderHook(
            () => useFindBoardFlowMetrics("b1", 30, "America/Sao_Paulo"),
            { wrapper }
        );

        await waitFor(() =>
            expect(result.current.data).toEqual({ period: 30 })
        );
        expect(findMock).toHaveBeenCalledWith("b1", {
            period: 30,
            timeZone: "America/Sao_Paulo",
        });
        expect(
            queryClient.getQueryData(
                queryKeys.boards.metrics("b1", 30, "America/Sao_Paulo")
            )
        ).toEqual({ period: 30 });
    });

    it("does not read without a board", () => {
        renderHook(() => useFindBoardFlowMetrics(undefined, 7, "UTC"), {
            wrapper,
        });

        expect(findMock).not.toHaveBeenCalled();
    });
});
