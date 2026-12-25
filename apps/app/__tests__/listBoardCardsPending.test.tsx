import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { useListBoardCards } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useListBoardCards";

const listChanges = vi.hoisted(() => vi.fn());

vi.mock("@/shared/lib/client", () => ({
    apiClient: { boardCard: { listChanges } },
}));
vi.mock("@/shared/providers/ApiAuthProvider", () => ({
    useSdkAuthorized: () => false,
}));

describe("useListBoardCards", () => {
    it("stays pending, not merely empty, while the session is not ready", () => {
        const queryClient = new QueryClient();
        const wrapper = ({ children }: { children: ReactNode }) => (
            <QueryClientProvider client={queryClient}>
                {children}
            </QueryClientProvider>
        );

        const { result } = renderHook(() => useListBoardCards("b1"), {
            wrapper,
        });

        expect(result.current.isPending).toBe(true);
        expect(result.current.isLoading).toBe(false);
        expect(result.current.data).toEqual([]);
        expect(listChanges).not.toHaveBeenCalled();
    });
});
