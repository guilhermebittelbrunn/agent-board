import type { CardChangesDTO, CardDTO } from "@repo/sdk/src/types";
import {
    focusManager,
    QueryClient,
    QueryClientProvider,
} from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useFindBoardCardBySlug } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useFindBoardCardBySlug";
import { useListBoardCards } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useListBoardCards";
import { queryKeys } from "@/shared/lib/queryKeys";

const { listChangesMock, findIfChangedMock } = vi.hoisted(() => ({
    listChangesMock: vi.fn(),
    findIfChangedMock: vi.fn(),
}));

vi.mock("@/shared/lib/client", () => ({
    apiClient: {
        boardCard: {
            listChanges: (...args: unknown[]) => listChangesMock(...args),
            findBySlugIfChanged: (...args: unknown[]) =>
                findIfChangedMock(...args),
        },
    },
}));
vi.mock("@/shared/providers/ApiAuthProvider", () => ({
    useSdkAuthorized: () => true,
}));

const BOARD_ID = "b1";
const POLL_MS = 15_000;
const SEVERAL_POLLS_MS = 60_000;
const CARD_REVISION = 5;
const AT = "2026-11-29T20:00:00.000Z";

const card = (slug: string, state: CardDTO["state"] = "running") =>
    ({ id: `${BOARD_ID}__${slug}`, slug, state, title: slug }) as CardDTO;

const answer = (
    mode: CardChangesDTO["meta"]["mode"],
    cards: CardDTO[],
    revision = 1,
    dispatchPause: CardChangesDTO["meta"]["dispatchPause"] = null
): CardChangesDTO => ({
    cards,
    meta: { revision, at: AT, mode, removedSlugs: [], dispatchPause },
});

let client: QueryClient;
const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
);

const flush = () => act(() => vi.advanceTimersByTimeAsync(0));

beforeEach(() => {
    vi.useFakeTimers();
    focusManager.setFocused(true);
    client = new QueryClient({
        defaultOptions: { queries: { retry: false, staleTime: 60_000 } },
    });
    listChangesMock.mockReset();
    findIfChangedMock.mockReset();
    listChangesMock.mockResolvedValue(answer("full", [card("a")]));
});

afterEach(() => {
    client.clear();
    focusManager.setFocused(undefined);
    vi.useRealTimers();
});

describe("board cards polling", () => {
    it("reads every 15 s while a card runs, sending the cursor of the last read", async () => {
        renderHook(() => useListBoardCards(BOARD_ID), { wrapper });
        await flush();
        expect(listChangesMock).toHaveBeenCalledTimes(1);
        expect(listChangesMock).toHaveBeenLastCalledWith(BOARD_ID, null);

        listChangesMock.mockResolvedValue(answer("unchanged", []));
        await act(() => vi.advanceTimersByTimeAsync(POLL_MS));

        expect(listChangesMock).toHaveBeenCalledTimes(2);
        expect(listChangesMock).toHaveBeenLastCalledWith(BOARD_ID, {
            revision: 1,
            since: AT,
        });
        expect(client.getQueryData(queryKeys.boards.cards(BOARD_ID))).toEqual([
            card("a"),
        ]);
    });

    it("sends nothing while the page is unfocused and reads once, at once, on coming back", async () => {
        renderHook(() => useListBoardCards(BOARD_ID), { wrapper });
        await flush();

        act(() => focusManager.setFocused(false));
        await act(() => vi.advanceTimersByTimeAsync(SEVERAL_POLLS_MS));
        expect(listChangesMock).toHaveBeenCalledTimes(1);

        act(() => focusManager.setFocused(true));
        await flush();
        expect(listChangesMock).toHaveBeenCalledTimes(2);
    });

    it("neither polls nor reads on coming back when nothing runs", async () => {
        listChangesMock.mockResolvedValue(answer("full", [card("a", "idle")]));
        renderHook(() => useListBoardCards(BOARD_ID), { wrapper });
        await flush();

        await act(() => vi.advanceTimersByTimeAsync(SEVERAL_POLLS_MS));
        act(() => focusManager.setFocused(false));
        act(() => focusManager.setFocused(true));
        await flush();

        expect(listChangesMock).toHaveBeenCalledTimes(1);
    });

    it("copies the pause the list answers into the board the screen holds", async () => {
        const pause = {
            pausedAt: "2026-12-03T13:20:00.000Z",
            pausedBy: { userId: "u1", login: "octo" },
        };
        client.setQueryData(queryKeys.boards.detail(BOARD_ID), {
            id: BOARD_ID,
            dispatchPause: null,
        });
        listChangesMock.mockResolvedValue(
            answer("full", [card("a")], 1, pause)
        );
        renderHook(() => useListBoardCards(BOARD_ID), { wrapper });
        await flush();

        expect(client.getQueryData(queryKeys.boards.detail(BOARD_ID))).toEqual({
            id: BOARD_ID,
            dispatchPause: pause,
        });

        listChangesMock.mockResolvedValue(answer("unchanged", [], 1, null));
        await act(() => vi.advanceTimersByTimeAsync(POLL_MS));

        expect(client.getQueryData(queryKeys.boards.detail(BOARD_ID))).toEqual({
            id: BOARD_ID,
            dispatchPause: null,
        });
    });

    it("does not rewrite the board when the pause is the one it holds", async () => {
        const pause = {
            pausedAt: "2026-12-03T13:20:00.000Z",
            pausedBy: { userId: "u1", login: "octo" },
        };
        const held = { id: BOARD_ID, dispatchPause: pause };
        client.setQueryData(queryKeys.boards.detail(BOARD_ID), held);
        listChangesMock.mockResolvedValue(
            answer("full", [card("a")], 1, { ...pause })
        );
        renderHook(() => useListBoardCards(BOARD_ID), { wrapper });
        await flush();

        expect(client.getQueryData(queryKeys.boards.detail(BOARD_ID))).toBe(
            held
        );
    });

    it("leaves the board alone when it is not in the cache", async () => {
        listChangesMock.mockResolvedValue(
            answer("full", [card("a")], 1, {
                pausedAt: "2026-12-03T13:20:00.000Z",
                pausedBy: { userId: "u1", login: "octo" },
            })
        );
        renderHook(() => useListBoardCards(BOARD_ID), { wrapper });
        await flush();

        expect(
            client.getQueryData(queryKeys.boards.detail(BOARD_ID))
        ).toBeUndefined();
    });

    it("merges a changes answer into the cards it holds", async () => {
        listChangesMock.mockResolvedValue(
            answer("full", [card("a"), card("b")])
        );
        renderHook(() => useListBoardCards(BOARD_ID), { wrapper });
        await flush();

        listChangesMock.mockResolvedValue(
            answer("changes", [card("b", "idle")], 2)
        );
        await act(() => vi.advanceTimersByTimeAsync(POLL_MS));

        expect(
            client
                .getQueryData<CardDTO[]>(queryKeys.boards.cards(BOARD_ID))
                ?.map((item) => [item.slug, item.state])
        ).toEqual([
            ["a", "running"],
            ["b", "idle"],
        ]);
    });
});

describe("card detail polling", () => {
    it("sends the board revision it holds and keeps the card on an unchanged answer", async () => {
        findIfChangedMock.mockResolvedValue({
            card: card("a"),
            revision: CARD_REVISION,
        });
        const { result } = renderHook(
            () => useFindBoardCardBySlug(BOARD_ID, "a"),
            { wrapper }
        );
        await flush();
        expect(findIfChangedMock).toHaveBeenLastCalledWith(BOARD_ID, "a", null);

        findIfChangedMock.mockResolvedValue({
            card: null,
            revision: CARD_REVISION,
        });
        await act(() => vi.advanceTimersByTimeAsync(POLL_MS));

        expect(findIfChangedMock).toHaveBeenLastCalledWith(
            BOARD_ID,
            "a",
            CARD_REVISION
        );
        expect(result.current.data).toEqual(card("a"));
    });
});
