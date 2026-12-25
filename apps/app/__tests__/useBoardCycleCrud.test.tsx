import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useBoardCycleCrud } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useBoardCycleCrud";
import { queryKeys } from "@/shared/lib/queryKeys";

const {
    createMock,
    stopMock,
    pauseMock,
    resumeMock,
    reviewMock,
    editQueueMock,
    pushMock,
    successAlertMock,
    errorAlertMock,
} = vi.hoisted(() => ({
    createMock: vi.fn(),
    stopMock: vi.fn(),
    pauseMock: vi.fn(),
    resumeMock: vi.fn(),
    reviewMock: vi.fn(),
    editQueueMock: vi.fn(),
    pushMock: vi.fn(),
    successAlertMock: vi.fn(),
    errorAlertMock: vi.fn(),
}));

vi.mock("@/shared/lib/client", () => ({
    apiClient: {
        boardCycle: {
            create: (...args: unknown[]) => createMock(...args),
            stop: (...args: unknown[]) => stopMock(...args),
            pause: (...args: unknown[]) => pauseMock(...args),
            resume: (...args: unknown[]) => resumeMock(...args),
            reviewDecision: (...args: unknown[]) => reviewMock(...args),
            editQueue: (...args: unknown[]) => editQueueMock(...args),
        },
    },
}));

vi.mock("next/navigation", () => ({
    useRouter: () => ({ push: pushMock }),
}));

vi.mock("@repo/design-system/hooks/useAlert", () => ({
    default: () => ({
        successAlert: successAlertMock,
        errorAlert: errorAlertMock,
    }),
}));

const BOARD_ID = "b1";

const apiError = (code: string) =>
    Object.assign(new Error(code), {
        isAxiosError: true,
        response: { status: 409, data: { error: { code } } },
    });

let queryClient: QueryClient;

function wrapper({ children }: { children: ReactNode }) {
    return (
        <QueryClientProvider client={queryClient}>
            {children}
        </QueryClientProvider>
    );
}

const body = {
    slugs: ["alpha"],
    options: {
        until: "pull_request" as const,
        concurrency: 1 as const,
        onFailure: "skip" as const,
        requestedExecutor: "auto" as const,
    },
};

beforeEach(() => {
    queryClient = new QueryClient({
        defaultOptions: { queries: { retry: false } },
    });
    for (const mock of [
        createMock,
        stopMock,
        pauseMock,
        resumeMock,
        reviewMock,
        editQueueMock,
        pushMock,
        successAlertMock,
        errorAlertMock,
    ]) {
        mock.mockReset();
    }
});

describe("useBoardCycleCrud", () => {
    it("refreshes cycles and cards and opens the new cycle", async () => {
        createMock.mockResolvedValue({ id: "c1", status: "running" });
        const invalidate = vi.spyOn(queryClient, "invalidateQueries");
        const { result } = renderHook(() => useBoardCycleCrud(BOARD_ID), {
            wrapper,
        });

        await act(async () => {
            await result.current.createCycleMutation.mutateAsync(body);
        });

        expect(createMock).toHaveBeenCalledWith(BOARD_ID, body);
        expect(invalidate).toHaveBeenCalledWith({
            queryKey: queryKeys.boards.cycles(BOARD_ID),
        });
        expect(invalidate).toHaveBeenCalledWith({
            queryKey: queryKeys.boards.cards(BOARD_ID),
        });
        expect(successAlertMock).toHaveBeenCalledWith("Ciclo iniciado.");
        expect(pushMock).toHaveBeenCalledWith(
            expect.stringContaining("/boards/b1/cycles/c1")
        );
    });

    it("says a queued cycle went to the queue", async () => {
        createMock.mockResolvedValue({ id: "c2", status: "queued" });
        const { result } = renderHook(() => useBoardCycleCrud(BOARD_ID), {
            wrapper,
        });

        await act(async () => {
            await result.current.createCycleMutation.mutateAsync(body);
        });

        expect(successAlertMock).toHaveBeenCalledWith("Ciclo na fila.");
    });

    it("shows the API error copy and stays on the page", async () => {
        createMock.mockRejectedValue(apiError("CYCLE_SPEC_BUSY"));
        const { result } = renderHook(() => useBoardCycleCrud(BOARD_ID), {
            wrapper,
        });

        await act(async () => {
            await expect(
                result.current.createCycleMutation.mutateAsync(body)
            ).rejects.toThrow("CYCLE_SPEC_BUSY");
        });

        expect(errorAlertMock).toHaveBeenCalledWith(
            "Alguma tarefa escolhida já está em outro ciclo."
        );
        expect(pushMock).not.toHaveBeenCalled();
    });

    it("stops the cycle and refreshes what it shows", async () => {
        stopMock.mockResolvedValue({ id: "c1", status: "stopped" });
        const invalidate = vi.spyOn(queryClient, "invalidateQueries");
        const { result } = renderHook(() => useBoardCycleCrud(BOARD_ID), {
            wrapper,
        });

        await act(async () => {
            await result.current.stopCycleMutation.mutateAsync("c1");
        });

        expect(stopMock).toHaveBeenCalledWith(BOARD_ID, "c1");
        expect(invalidate).toHaveBeenCalledWith({
            queryKey: queryKeys.boards.cycles(BOARD_ID),
        });
        expect(successAlertMock).toHaveBeenCalledWith("Ciclo parado.");
    });

    it("pauses and resumes the cycle, refreshing what the screen shows", async () => {
        pauseMock.mockResolvedValue({ id: "c1", status: "paused" });
        resumeMock.mockResolvedValue({ id: "c1", status: "running" });
        const invalidate = vi.spyOn(queryClient, "invalidateQueries");
        const { result } = renderHook(() => useBoardCycleCrud(BOARD_ID), {
            wrapper,
        });

        await act(async () => {
            await result.current.pauseCycleMutation.mutateAsync("c1");
        });
        expect(pauseMock).toHaveBeenCalledWith(BOARD_ID, "c1");
        expect(successAlertMock).toHaveBeenLastCalledWith(
            "Ciclo pausado. O que está rodando termina e nada novo começa."
        );

        await act(async () => {
            await result.current.resumeCycleMutation.mutateAsync("c1");
        });
        expect(resumeMock).toHaveBeenCalledWith(BOARD_ID, "c1");
        expect(successAlertMock).toHaveBeenLastCalledWith("Ciclo retomado.");
        expect(invalidate).toHaveBeenCalledWith({
            queryKey: queryKeys.boards.cycles(BOARD_ID),
        });
    });

    it("reviews a decision with the cycle id kept out of the body", async () => {
        reviewMock.mockResolvedValue({});
        const invalidate = vi.spyOn(queryClient, "invalidateQueries");
        const { result } = renderHook(() => useBoardCycleCrud(BOARD_ID), {
            wrapper,
        });

        await act(async () => {
            await result.current.reviewDecisionMutation.mutateAsync({
                cycleId: "c1",
                verdict: "change",
                eventId: "e1",
                index: 2,
                answer: "Use a tabela existente.",
            });
        });

        expect(reviewMock).toHaveBeenCalledWith(BOARD_ID, "c1", {
            verdict: "change",
            eventId: "e1",
            index: 2,
            answer: "Use a tabela existente.",
        });
        expect(successAlertMock).toHaveBeenCalledWith("Mudança registrada.");
        expect(invalidate).toHaveBeenCalledWith({
            queryKey: queryKeys.boards.cycles(BOARD_ID),
        });
    });

    it("shows the API refusal of a decision already applied", async () => {
        reviewMock.mockRejectedValue(
            apiError("CYCLE_DECISION_ALREADY_APPLIED")
        );
        const { result } = renderHook(() => useBoardCycleCrud(BOARD_ID), {
            wrapper,
        });

        await act(async () => {
            await expect(
                result.current.reviewDecisionMutation.mutateAsync({
                    cycleId: "c1",
                    verdict: "agree",
                    eventId: "e1",
                    index: 0,
                })
            ).rejects.toThrow();
        });

        expect(errorAlertMock).toHaveBeenCalledWith(
            "A mudança desta decisão já foi aplicada."
        );
    });
});

describe("editCycleQueueMutation", () => {
    const detailKey = queryKeys.boards.cycle(BOARD_ID, "c1");
    const variables = {
        cycleId: "c1",
        edit: { action: "remove" as const, slug: "alpha" },
    };

    it("writes the answer into the cached detail", async () => {
        queryClient.setQueryData(detailKey, {
            cycle: { id: "c1", items: [] },
            cards: [],
        });
        const updated = { id: "c1", items: [{ slug: "beta" }] };
        editQueueMock.mockResolvedValue(updated);
        const { result } = renderHook(() => useBoardCycleCrud(BOARD_ID), {
            wrapper,
        });

        await act(() =>
            result.current.editCycleQueueMutation.mutateAsync(variables)
        );

        expect(editQueueMock).toHaveBeenCalledWith(
            BOARD_ID,
            "c1",
            variables.edit
        );
        expect(queryClient.getQueryData(detailKey)).toEqual({
            cycle: updated,
            cards: [],
        });
    });

    it("shows the refusal and reads the board again", async () => {
        queryClient.setQueryData(detailKey, { cycle: { id: "c1" } });
        editQueueMock.mockRejectedValue(apiError("CYCLE_ITEM_STARTED"));
        const { result } = renderHook(() => useBoardCycleCrud(BOARD_ID), {
            wrapper,
        });

        await act(async () => {
            await expect(
                result.current.editCycleQueueMutation.mutateAsync(variables)
            ).rejects.toThrow();
        });

        expect(errorAlertMock).toHaveBeenCalledWith(
            "Esta tarefa já começou a rodar."
        );
        expect(queryClient.getQueryState(detailKey)?.isInvalidated).toBe(true);
    });
});
