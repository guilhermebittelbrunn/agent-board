import type { CardChangesDTO, CardDTO } from "@repo/sdk/src/types";
import { focusManager, useQueryClient } from "@tanstack/react-query";
import { act, fireEvent, render, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useListBoardCards } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useListBoardCards";
import { queryKeys } from "@/shared/lib/queryKeys";
import { QueryProvider } from "@/shared/providers/QueryProvider";

const { listChangesMock } = vi.hoisted(() => ({
    listChangesMock: vi.fn(),
}));

vi.mock("@/shared/lib/client", () => ({
    apiClient: {
        boardCard: {
            listChanges: (...args: unknown[]) => listChangesMock(...args),
        },
    },
}));
vi.mock("@/shared/providers/ApiAuthProvider", () => ({
    useSdkAuthorized: () => true,
}));

const BOARD_ID = "b1";
const DEFAULT_GC_MS = 300_000;
const ONE_MINUTE_MS = 60_000;
const PAST_DEFAULT_GC_MS = DEFAULT_GC_MS + ONE_MINUTE_MS;
const TWO_MINUTES_MS = 2 * ONE_MINUTE_MS;
const AT = "2026-11-29T20:00:00.000Z";

const runningCard = {
    id: `${BOARD_ID}__a`,
    slug: "a",
    state: "running",
    title: "a",
} as CardDTO;

const answer = (
    mode: CardChangesDTO["meta"]["mode"],
    cards: CardDTO[]
): CardChangesDTO => ({
    cards,
    meta: { revision: 7, at: AT, mode, removedSlugs: [], dispatchPause: null },
});

const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryProvider>{children}</QueryProvider>
);

const flush = () => act(() => vi.advanceTimersByTimeAsync(0));

beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(document, "hasFocus").mockReturnValue(true);
    listChangesMock.mockReset();
    listChangesMock.mockResolvedValueOnce(answer("full", [runningCard]));
    listChangesMock.mockResolvedValue(answer("unchanged", []));
});

afterEach(() => {
    focusManager.setFocused(undefined);
    vi.restoreAllMocks();
    vi.useRealTimers();
});

describe("cards cursor retention in the app query client", () => {
    it("keeps a cursor nobody observes past the default gc, while an unobserved query is dropped", async () => {
        let captured: ReturnType<typeof useQueryClient> | undefined;
        const Capture = () => {
            captured = useQueryClient();
            return null;
        };
        render(<Capture />, { wrapper });
        const client = captured as ReturnType<typeof useQueryClient>;

        client.setQueryData(queryKeys.boards.cardsCursor(BOARD_ID), {
            revision: 7,
            since: AT,
        });
        client.setQueryData(queryKeys.boards.cardCursor(BOARD_ID, "a"), {
            revision: 7,
        });
        client.setQueryData(queryKeys.boards.members(BOARD_ID), []);

        await act(() => vi.advanceTimersByTimeAsync(PAST_DEFAULT_GC_MS));

        expect(
            client.getQueryData(queryKeys.boards.cardsCursor(BOARD_ID))
        ).toEqual({ revision: 7, since: AT });
        expect(
            client.getQueryData(queryKeys.boards.cardCursor(BOARD_ID, "a"))
        ).toEqual({ revision: 7 });
        expect(
            client.getQueryData(queryKeys.boards.members(BOARD_ID))
        ).toBeUndefined();
    });

    it("pauses after five idle minutes and reads at once on the next interaction, still sending the cursor", async () => {
        renderHook(() => useListBoardCards(BOARD_ID), { wrapper });
        await flush();
        expect(listChangesMock).toHaveBeenLastCalledWith(BOARD_ID, null);

        await act(() => vi.advanceTimersByTimeAsync(PAST_DEFAULT_GC_MS));
        const callsWhileIdle = listChangesMock.mock.calls.length;
        await act(() => vi.advanceTimersByTimeAsync(TWO_MINUTES_MS));
        expect(listChangesMock).toHaveBeenCalledTimes(callsWhileIdle);

        fireEvent.pointerDown(window);
        await flush();

        expect(listChangesMock).toHaveBeenCalledTimes(callsWhileIdle + 1);
        expect(listChangesMock).toHaveBeenLastCalledWith(BOARD_ID, {
            revision: 7,
            since: AT,
        });
    });
});
