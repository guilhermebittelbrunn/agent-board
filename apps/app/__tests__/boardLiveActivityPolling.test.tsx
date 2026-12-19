import { globalTranslations } from "@repo/internationalization/translations/global";
import type {
    CardChangesDTO,
    CardDTO,
    CardLiveActivityDTO,
} from "@repo/sdk/src/types";
import { QueryClient } from "@tanstack/react-query";
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CardLiveActivity } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardLiveActivity";
import { fetchBoardCards } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useListBoardCards";
import { queryKeys } from "@/shared/lib/queryKeys";

const { listChangesMock } = vi.hoisted(() => ({ listChangesMock: vi.fn() }));

vi.mock("@/shared/lib/client", () => ({
    apiClient: {
        boardCard: {
            listChanges: (...args: unknown[]) => listChangesMock(...args),
        },
    },
}));

const BOARD_ID = "b1";
const AT = "2026-12-19T15:00:00.000Z";

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;

const runningCard = (overrides: Partial<CardDTO> = {}) =>
    ({
        id: `${BOARD_ID}__a`,
        slug: "a",
        state: "running",
        title: "a",
        activeRunId: "run-1",
        ...overrides,
    }) as CardDTO;

const activity = (
    overrides: Partial<CardLiveActivityDTO> = {}
): CardLiveActivityDTO => ({
    cardId: `${BOARD_ID}__a`,
    runId: "run-1",
    name: "Bash",
    detail: "pnpm test",
    subagent: false,
    at: AT,
    ...overrides,
});

const answer = (
    mode: CardChangesDTO["meta"]["mode"],
    cards: CardDTO[],
    liveActivity: CardLiveActivityDTO[] | null | undefined
): CardChangesDTO => ({
    cards,
    meta: {
        revision: 7,
        at: AT,
        mode,
        removedSlugs: [],
        dispatchPause: null,
        liveActivity,
    },
});

describe("fetchBoardCards live activity", () => {
    let queryClient: QueryClient;

    beforeEach(() => {
        listChangesMock.mockReset();
        queryClient = new QueryClient({
            defaultOptions: { queries: { retry: false } },
        });
    });

    it("copies the meta activity onto the card that owns the active run", async () => {
        listChangesMock.mockResolvedValueOnce(
            answer("full", [runningCard()], [activity()])
        );

        const cards = await fetchBoardCards(BOARD_ID, queryClient);

        expect(cards?.[0]?.liveActivity).toEqual(activity());
    });

    it("ignores an activity whose run is not the card's active run", async () => {
        listChangesMock.mockResolvedValueOnce(
            answer("full", [runningCard()], [activity({ runId: "run-0" })])
        );

        const cards = await fetchBoardCards(BOARD_ID, queryClient);

        expect(cards?.[0]?.liveActivity ?? null).toBeNull();
    });

    it("keeps the cached line when an unchanged poll carries a null activity", async () => {
        listChangesMock.mockResolvedValueOnce(
            answer("full", [runningCard()], [activity()])
        );
        const first = await fetchBoardCards(BOARD_ID, queryClient);
        queryClient.setQueryData(queryKeys.boards.cards(BOARD_ID), first);
        listChangesMock.mockResolvedValueOnce(answer("unchanged", [], null));

        const second = await fetchBoardCards(BOARD_ID, queryClient);

        expect(second).toBe(first);
        expect(second?.[0]?.liveActivity).toEqual(activity());
    });

    it("keeps the cached line when an old API answers without the field", async () => {
        listChangesMock.mockResolvedValueOnce(
            answer("full", [runningCard()], [activity()])
        );
        const first = await fetchBoardCards(BOARD_ID, queryClient);
        queryClient.setQueryData(queryKeys.boards.cards(BOARD_ID), first);
        listChangesMock.mockResolvedValueOnce(
            answer("unchanged", [], undefined)
        );

        const second = await fetchBoardCards(BOARD_ID, queryClient);

        expect(second).toBe(first);
    });

    it("updates only the changed card when an unchanged poll brings a new action", async () => {
        const other = runningCard({
            id: `${BOARD_ID}__b`,
            slug: "b",
            activeRunId: "run-2",
        });
        listChangesMock.mockResolvedValueOnce(
            answer(
                "full",
                [runningCard(), other],
                [activity(), activity({ cardId: other.id, runId: "run-2" })]
            )
        );
        const first = (await fetchBoardCards(BOARD_ID, queryClient)) ?? [];
        queryClient.setQueryData(queryKeys.boards.cards(BOARD_ID), first);
        listChangesMock.mockResolvedValueOnce(
            answer(
                "unchanged",
                [],
                [
                    activity({ name: "Read", detail: "a.ts" }),
                    activity({ cardId: other.id, runId: "run-2" }),
                ]
            )
        );

        const second = (await fetchBoardCards(BOARD_ID, queryClient)) ?? [];

        expect(second[0]?.liveActivity?.name).toBe("Read");
        expect(second[1]).toBe(first[1]);
    });

    it("drops the line once the run leaves the live list", async () => {
        listChangesMock.mockResolvedValueOnce(
            answer("full", [runningCard()], [activity()])
        );
        const first = await fetchBoardCards(BOARD_ID, queryClient);
        queryClient.setQueryData(queryKeys.boards.cards(BOARD_ID), first);
        listChangesMock.mockResolvedValueOnce(answer("unchanged", [], []));

        const second = await fetchBoardCards(BOARD_ID, queryClient);

        expect(second?.[0]?.liveActivity ?? null).toBeNull();
    });
});

describe("CardLiveActivity clock", () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });

    afterEach(() => {
        cleanup();
        vi.restoreAllMocks();
        vi.useRealTimers();
    });

    it("starts no timer on a card without activity", () => {
        const setIntervalSpy = vi.spyOn(globalThis, "setInterval");

        render(
            <CardLiveActivity
                boardsDictionary={boardsDictionary}
                card={runningCard()}
            />
        );

        expect(setIntervalSpy).not.toHaveBeenCalled();
    });

    it("starts no timer when the activity belongs to another run", () => {
        const setIntervalSpy = vi.spyOn(globalThis, "setInterval");

        render(
            <CardLiveActivity
                boardsDictionary={boardsDictionary}
                card={runningCard({ liveActivity: activity({ runId: "old" }) })}
            />
        );

        expect(setIntervalSpy).not.toHaveBeenCalled();
    });

    it("starts one timer on a card with a live action", () => {
        const setIntervalSpy = vi.spyOn(globalThis, "setInterval");

        render(
            <CardLiveActivity
                boardsDictionary={boardsDictionary}
                card={runningCard({ liveActivity: activity() })}
            />
        );

        expect(setIntervalSpy).toHaveBeenCalledTimes(1);
    });
});
