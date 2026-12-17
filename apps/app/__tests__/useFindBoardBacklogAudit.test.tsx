import type { BacklogAuditDTO } from "@repo/sdk/src/types";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { queryKeys } from "@/shared/lib/queryKeys";

const { findLatestMock } = vi.hoisted(() => ({ findLatestMock: vi.fn() }));

vi.mock("@/shared/lib/client", () => ({
    apiClient: {
        boardBacklogAudit: {
            findLatest: (...args: unknown[]) => findLatestMock(...args),
        },
    },
}));
vi.mock("@/shared/hooks/useAuthorizedQuery", async () => {
    const { useQuery } = await import("@tanstack/react-query");
    return { useAuthorizedQuery: useQuery };
});

const { findBoardBacklogAudit, useFindBoardBacklogAudit } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useFindBoardBacklogAudit"
);

const BOARD_ID = "b1";
const audit = { id: "a1", status: "queued" } as BacklogAuditDTO;

let queryClient: QueryClient;

function wrapper({ children }: { children: ReactNode }) {
    return (
        <QueryClientProvider client={queryClient}>
            {children}
        </QueryClientProvider>
    );
}

beforeEach(() => {
    findLatestMock.mockReset();
    queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
});

describe("findBoardBacklogAudit", () => {
    it("returns null without calling the API when there is no board id", async () => {
        expect(await findBoardBacklogAudit(undefined)).toBeNull();
        expect(findLatestMock).not.toHaveBeenCalled();
    });

    it("asks the API for the latest audit of the board", async () => {
        findLatestMock.mockResolvedValue(audit);

        expect(await findBoardBacklogAudit(BOARD_ID)).toBe(audit);
        expect(findLatestMock).toHaveBeenCalledWith(BOARD_ID);
    });
});

describe("useFindBoardBacklogAudit", () => {
    it("stores the audit under the board's audit key", async () => {
        findLatestMock.mockResolvedValue(audit);

        const { result } = renderHook(
            () => useFindBoardBacklogAudit(BOARD_ID, true),
            { wrapper }
        );

        await waitFor(() => expect(result.current.data).toEqual(audit));
        expect(
            queryClient.getQueryData(queryKeys.boards.backlogAudit(BOARD_ID))
        ).toEqual(audit);
    });

    it("does not query when disabled", () => {
        const { result } = renderHook(
            () => useFindBoardBacklogAudit(BOARD_ID, false),
            { wrapper }
        );

        expect(findLatestMock).not.toHaveBeenCalled();
        expect(result.current.data).toBeNull();
    });

    it("does not query without a board id", () => {
        renderHook(() => useFindBoardBacklogAudit(undefined, true), {
            wrapper,
        });

        expect(findLatestMock).not.toHaveBeenCalled();
    });

    it("answers null when the board has no audit yet", async () => {
        findLatestMock.mockResolvedValue(null);

        const { result } = renderHook(
            () => useFindBoardBacklogAudit(BOARD_ID, true),
            { wrapper }
        );

        await waitFor(() => expect(findLatestMock).toHaveBeenCalled());
        expect(result.current.data).toBeNull();
    });
});
