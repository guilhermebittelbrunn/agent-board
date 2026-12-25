/** biome-ignore-all lint/style/noMagicNumbers: the numbers are read counts. */
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useFindCardBranchChanges } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useFindCardBranchChanges";

const { findMock } = vi.hoisted(() => ({ findMock: vi.fn() }));

vi.mock("@/shared/lib/client", () => ({
    apiClient: {
        boardCard: {
            findBranchChanges: (...args: unknown[]) => findMock(...args),
        },
    },
}));
vi.mock("@/shared/hooks/useAuthorizedQuery", async () => {
    const { useQuery } = await import("@tanstack/react-query");
    return { useAuthorizedQuery: useQuery };
});

type Card = Parameters<typeof useFindCardBranchChanges>[1];

const card = (activeRunId: string | null, headSha?: string) =>
    ({
        slug: "x",
        activeRunId,
        pullRequest: headSha ? { headSha } : null,
    }) as unknown as Card;

function renderChanges(initial: Card, enabled = true) {
    const client = new QueryClient({
        defaultOptions: { queries: { retry: false, staleTime: 60_000 } },
    });
    const wrapper = ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    return renderHook(
        (props: Card) => useFindCardBranchChanges("b1", props, enabled),
        { wrapper, initialProps: initial }
    );
}

beforeEach(() => {
    findMock.mockReset();
    findMock.mockResolvedValue({ status: "ready" });
});

describe("useFindCardBranchChanges", () => {
    it("reads once while the run and the pull request do not change", async () => {
        const { result, rerender } = renderChanges(card("run1"));
        await waitFor(() => expect(result.current.data).toBeDefined());

        rerender(card("run1"));
        rerender(card("run1"));

        expect(findMock).toHaveBeenCalledTimes(1);
    });

    it("reads again when a run ends and when the pull request head moves", async () => {
        const { result, rerender } = renderChanges(card("run1"));
        await waitFor(() => expect(result.current.data).toBeDefined());

        rerender(card(null));
        await waitFor(() => expect(findMock).toHaveBeenCalledTimes(2));
        rerender(card(null, "sha1"));
        await waitFor(() => expect(findMock).toHaveBeenCalledTimes(3));
        rerender(card("run2", "sha1"));

        expect(findMock).toHaveBeenCalledTimes(3);
    });

    it("keeps the previous answer while the same card is read again", async () => {
        const { result, rerender } = renderChanges(card("run1"));
        await waitFor(() => expect(result.current.data).toBeDefined());
        findMock.mockReturnValue(new Promise(vi.fn()));

        rerender(card(null));

        expect(result.current.data).toEqual({ status: "ready" });
        expect(result.current.isPlaceholderData).toBe(true);
    });

    it("never shows the answer of another card", async () => {
        const { result, rerender } = renderChanges(card("run1"));
        await waitFor(() => expect(result.current.data).toBeDefined());
        findMock.mockReturnValue(new Promise(vi.fn()));

        rerender({ ...card("run1"), slug: "y" });

        expect(result.current.data).toBeUndefined();
    });

    it("does not read while disabled", () => {
        renderChanges(card(null), false);

        expect(findMock).not.toHaveBeenCalled();
    });
});
