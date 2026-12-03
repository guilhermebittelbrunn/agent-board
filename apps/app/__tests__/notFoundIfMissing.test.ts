import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { QueryClient } from "@tanstack/react-query";
import { AxiosError, AxiosHeaders } from "axios";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { notFoundMock } = vi.hoisted(() => ({ notFoundMock: vi.fn() }));

vi.mock("next/navigation", () => ({ notFound: notFoundMock }));

const { notFoundIfMissing } = await import("@/lib/server/notFoundIfMissing");

const BOARD_KEY = ["boards", "detail", "b1"];
const CARD_KEY = ["boards", "card", "b1", "login"];

const httpError = (status: number) =>
    new AxiosError("request failed", "ERR_BAD_REQUEST", undefined, null, {
        status,
        statusText: "",
        headers: {},
        config: { headers: new AxiosHeaders() },
        data: { error: { code: "BOARD_NOT_FOUND" } },
    });

const prefetch = async (
    queryClient: QueryClient,
    key: string[],
    result: () => Promise<unknown>
) =>
    queryClient.prefetchQuery({ queryKey: key, queryFn: result, retry: false });

beforeEach(() => {
    notFoundMock.mockReset();
});

describe("notFoundIfMissing", () => {
    it("chama notFound quando um prefetch respondeu 404", async () => {
        const queryClient = new QueryClient();
        await prefetch(queryClient, BOARD_KEY, async () => ({ id: "b1" }));
        await prefetch(queryClient, CARD_KEY, () =>
            Promise.reject(httpError(HTTP_STATUS.NOT_FOUND))
        );

        notFoundIfMissing(queryClient, BOARD_KEY, CARD_KEY);

        expect(notFoundMock).toHaveBeenCalledTimes(1);
    });

    it("não chama com sucesso, com erro 500 nem sem estado no cache", async () => {
        const queryClient = new QueryClient();
        await prefetch(queryClient, BOARD_KEY, async () => ({ id: "b1" }));
        await prefetch(queryClient, CARD_KEY, () =>
            Promise.reject(httpError(HTTP_STATUS.INTERNAL_SERVER_ERROR))
        );

        notFoundIfMissing(queryClient, BOARD_KEY, CARD_KEY, ["never"]);

        expect(notFoundMock).not.toHaveBeenCalled();
    });
});
