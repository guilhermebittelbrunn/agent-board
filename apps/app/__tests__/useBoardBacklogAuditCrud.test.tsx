import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useBoardBacklogAuditCrud } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useBoardBacklogAuditCrud";
import { queryKeys } from "@/shared/lib/queryKeys";

const { createMock, successAlertMock, errorAlertMock } = vi.hoisted(() => ({
    createMock: vi.fn(),
    successAlertMock: vi.fn(),
    errorAlertMock: vi.fn(),
}));

vi.mock("@/shared/lib/client", () => ({
    apiClient: {
        boardBacklogAudit: {
            create: (...args: unknown[]) => createMock(...args),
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
const CONFLICT = 409;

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
    for (const mock of [createMock, successAlertMock, errorAlertMock]) {
        mock.mockReset();
    }
});

describe("useBoardBacklogAuditCrud", () => {
    it("stores the queued audit in the cache and says so", async () => {
        const audit = { id: "a1", status: "queued" };
        createMock.mockResolvedValue(audit);
        const { result } = renderHook(
            () => useBoardBacklogAuditCrud(BOARD_ID),
            {
                wrapper,
            }
        );

        await act(async () => {
            await result.current.createAuditMutation.mutateAsync();
        });

        expect(createMock).toHaveBeenCalledWith(BOARD_ID);
        expect(
            queryClient.getQueryData(queryKeys.boards.backlogAudit(BOARD_ID))
        ).toEqual(audit);
        expect(successAlertMock).toHaveBeenCalledWith("Auditoria na fila.");
    });

    it("shows the translated error and reads the audit that already exists", async () => {
        createMock.mockRejectedValue(
            Object.assign(new Error("x"), {
                isAxiosError: true,
                response: {
                    status: CONFLICT,
                    data: { error: { code: "BACKLOG_AUDIT_ALREADY_ACTIVE" } },
                },
            })
        );
        const invalidate = vi.spyOn(queryClient, "invalidateQueries");
        const { result } = renderHook(
            () => useBoardBacklogAuditCrud(BOARD_ID),
            {
                wrapper,
            }
        );

        await act(async () => {
            await result.current.createAuditMutation.mutateAsync().catch(() => {
                /* the error is shown by the hook */
            });
        });

        expect(errorAlertMock).toHaveBeenCalledWith(
            "Já existe uma auditoria do backlog na fila, rodando ou com PR aberta."
        );
        expect(invalidate).toHaveBeenCalledWith({
            queryKey: queryKeys.boards.backlogAudit(BOARD_ID),
        });
    });
});
