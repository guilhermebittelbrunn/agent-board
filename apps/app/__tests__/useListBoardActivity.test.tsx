import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { listMock } = vi.hoisted(() => ({ listMock: vi.fn() }));

vi.mock("@/shared/lib/client", () => ({
    apiClient: {
        boardActivity: { list: (...args: unknown[]) => listMock(...args) },
    },
}));
vi.mock("@/shared/providers/ApiAuthProvider", () => ({
    useSdkAuthorized: () => true,
}));

const { useListBoardActivity, BOARD_ACTIVITY_PAGE_SIZE } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useListBoardActivity"
);

const entry = (id: string) => ({
    id,
    boardId: "b1",
    actor: { userId: "u1", login: "octo" },
    detail: { kind: "credential_save", stageKey: "dev" },
    createdAt: "2026-12-02T15:40:00.000Z",
});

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
    listMock.mockReset();
});

describe("useListBoardActivity", () => {
    it("reads the first page and then the next one with the cursor", async () => {
        listMock
            .mockResolvedValueOnce({ items: [entry("a2")], nextCursor: "c1" })
            .mockResolvedValueOnce({ items: [entry("a1")], nextCursor: null });

        const { result } = renderHook(() => useListBoardActivity("b1"), {
            wrapper,
        });

        await waitFor(() => expect(result.current.data).toHaveLength(1));
        expect(listMock).toHaveBeenLastCalledWith("b1", {
            limit: BOARD_ACTIVITY_PAGE_SIZE,
            cursor: null,
        });
        expect(result.current.hasNextPage).toBe(true);

        await act(async () => {
            await result.current.fetchNextPage();
        });

        expect(listMock).toHaveBeenLastCalledWith("b1", {
            limit: BOARD_ACTIVITY_PAGE_SIZE,
            cursor: "c1",
        });
        await waitFor(() =>
            expect(result.current.data.map((item) => item.id)).toEqual([
                "a2",
                "a1",
            ])
        );
    });

    it("has no next page when the cursor is null", async () => {
        listMock.mockResolvedValue({ items: [entry("a1")], nextCursor: null });

        const { result } = renderHook(() => useListBoardActivity("b1"), {
            wrapper,
        });

        await waitFor(() => expect(result.current.data).toHaveLength(1));
        expect(result.current.hasNextPage).toBe(false);
    });

    it("does not read without a board id", () => {
        renderHook(() => useListBoardActivity(""), { wrapper });

        expect(listMock).not.toHaveBeenCalled();
    });
});
