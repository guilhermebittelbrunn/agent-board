import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useBoardDiscoveryCrud } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useBoardDiscoveryCrud";
import { queryKeys } from "@/shared/lib/queryKeys";

const {
    createMock,
    acceptMock,
    discardMock,
    successAlertMock,
    errorAlertMock,
} = vi.hoisted(() => ({
    createMock: vi.fn(),
    acceptMock: vi.fn(),
    discardMock: vi.fn(),
    successAlertMock: vi.fn(),
    errorAlertMock: vi.fn(),
}));

vi.mock("@/shared/lib/client", () => ({
    apiClient: {
        boardDiscovery: {
            create: (...args: unknown[]) => createMock(...args),
            accept: (...args: unknown[]) => acceptMock(...args),
            discard: (...args: unknown[]) => discardMock(...args),
        },
    },
}));

vi.mock("@repo/design-system/hooks/useAlert", () => ({
    default: () => ({
        successAlert: successAlertMock,
        errorAlert: errorAlertMock,
    }),
}));

const BOARD_ID = "b1";
const DISCOVERY_ID = "d1";

const apiError = (code: string) =>
    Object.assign(new Error(code), {
        isAxiosError: true,
        response: { status: 409, data: { error: { code } } },
    });

const proposal = (overrides: Record<string, unknown> = {}) => ({
    id: "p1",
    title: "Uma proposta",
    status: "pending",
    discardReason: null,
    cardSlug: null,
    ...overrides,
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
    for (const mock of [
        createMock,
        acceptMock,
        discardMock,
        successAlertMock,
        errorAlertMock,
    ]) {
        mock.mockReset();
    }
    queryClient.setQueryData(
        queryKeys.boards.discovery(BOARD_ID, DISCOVERY_ID),
        {
            id: DISCOVERY_ID,
            proposals: [proposal(), proposal({ id: "p2" })],
        }
    );
});

describe("useBoardDiscoveryCrud", () => {
    it("creates the discovery, says it is queued and refreshes the list", async () => {
        createMock.mockResolvedValue({ id: "d2", status: "queued" });
        const invalidate = vi.spyOn(queryClient, "invalidateQueries");
        const { result } = renderHook(() => useBoardDiscoveryCrud(BOARD_ID), {
            wrapper,
        });
        const body = {
            sources: ["code" as const],
            focus: "balanced" as const,
            context: "",
            count: 5 as const,
        };

        await act(async () => {
            await result.current.createDiscoveryMutation.mutateAsync(body);
        });

        expect(createMock).toHaveBeenCalledWith(BOARD_ID, body);
        expect(invalidate).toHaveBeenCalledWith({
            queryKey: queryKeys.boards.discoveries(BOARD_ID),
        });
        expect(successAlertMock).toHaveBeenCalledWith(
            "Descoberta na fila. As propostas aparecem aqui."
        );
    });

    it("accepting writes the proposal back and refreshes the discoveries and the cards", async () => {
        acceptMock.mockResolvedValue({
            proposal: proposal({
                status: "accepted",
                cardSlug: "uma-proposta",
            }),
            card: {},
            run: { id: "r1" },
        });
        const invalidate = vi.spyOn(queryClient, "invalidateQueries");
        const { result } = renderHook(() => useBoardDiscoveryCrud(BOARD_ID), {
            wrapper,
        });

        await act(async () => {
            await result.current.acceptProposalMutation.mutateAsync({
                discoveryId: DISCOVERY_ID,
                proposalId: "p1",
                refine: true,
            });
        });

        expect(acceptMock).toHaveBeenCalledWith(BOARD_ID, DISCOVERY_ID, "p1", {
            refine: true,
        });
        const cached = queryClient.getQueryData<{
            proposals: { id: string; status: string }[];
        }>(queryKeys.boards.discovery(BOARD_ID, DISCOVERY_ID));
        expect(cached?.proposals.map((item) => item.status)).toEqual([
            "accepted",
            "pending",
        ]);
        expect(invalidate).toHaveBeenCalledWith({
            queryKey: queryKeys.boards.discoveries(BOARD_ID),
        });
        expect(invalidate).toHaveBeenCalledWith({
            queryKey: queryKeys.boards.cards(BOARD_ID),
        });
        expect(successAlertMock).toHaveBeenCalledWith(
            "Proposta aceita. O rascunho está em Rascunhos."
        );
    });

    it("says the draft was not queued when the accept answers without a run", async () => {
        acceptMock.mockResolvedValue({
            proposal: proposal({ status: "accepted" }),
            card: {},
            run: null,
        });
        const { result } = renderHook(() => useBoardDiscoveryCrud(BOARD_ID), {
            wrapper,
        });

        await act(async () => {
            await result.current.acceptProposalMutation.mutateAsync({
                discoveryId: DISCOVERY_ID,
                proposalId: "p1",
                refine: false,
            });
        });

        expect(successAlertMock).toHaveBeenCalledWith(
            expect.stringContaining("rode a escrita de novo")
        );
    });

    it("discarding writes the proposal with its reason back", async () => {
        discardMock.mockResolvedValue(
            proposal({ status: "discarded", discardReason: "fora do escopo" })
        );
        const { result } = renderHook(() => useBoardDiscoveryCrud(BOARD_ID), {
            wrapper,
        });

        await act(async () => {
            await result.current.discardProposalMutation.mutateAsync({
                discoveryId: DISCOVERY_ID,
                proposalId: "p1",
                reason: "fora do escopo",
            });
        });

        expect(discardMock).toHaveBeenCalledWith(BOARD_ID, DISCOVERY_ID, "p1", {
            reason: "fora do escopo",
        });
        const cached = queryClient.getQueryData<{
            proposals: { discardReason: string | null }[];
        }>(queryKeys.boards.discovery(BOARD_ID, DISCOVERY_ID));
        expect(cached?.proposals[0]?.discardReason).toBe("fora do escopo");
    });

    it("shows the API error copy when the proposal was already decided", async () => {
        acceptMock.mockRejectedValue(
            apiError("DISCOVERY_PROPOSAL_ALREADY_DECIDED")
        );
        const { result } = renderHook(() => useBoardDiscoveryCrud(BOARD_ID), {
            wrapper,
        });

        await act(async () => {
            await expect(
                result.current.acceptProposalMutation.mutateAsync({
                    discoveryId: DISCOVERY_ID,
                    proposalId: "p1",
                    refine: false,
                })
            ).rejects.toThrow("DISCOVERY_PROPOSAL_ALREADY_DECIDED");
        });

        expect(errorAlertMock).toHaveBeenCalledWith(
            "Esta proposta já foi decidida. Atualize a página."
        );
    });
});
