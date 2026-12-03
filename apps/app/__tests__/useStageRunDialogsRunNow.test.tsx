import { globalTranslations } from "@repo/internationalization/translations/global";
import type { BoardViewDTO } from "@repo/sdk/src/types";
import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { runBoard, runCard } from "./runCardFixtures";

const { runNowMutate, state } = vi.hoisted(() => ({
    runNowMutate: vi.fn(),
    state: { pending: false },
}));

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useBoardCardCrud",
    () => ({
        useBoardCardCrud: () => ({
            triggerMutation: { mutate: vi.fn(), isPending: false },
            stopMutation: { mutate: vi.fn(), isPending: false },
            runNowMutation: { mutate: runNowMutate, isPending: state.pending },
        }),
    })
);

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useListBoardCycles",
    () => ({
        useListBoardCycles: () => ({ data: [] }),
    })
);

const { useStageRunDialogs } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/useStageRunDialogs"
);

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;

const setup = (onAnnounce = vi.fn()) =>
    renderHook(() =>
        useStageRunDialogs({
            boardId: "b1",
            board: runBoard() as BoardViewDTO,
            cards: [],
            boardsDictionary,
            onAnnounce,
        })
    );

beforeEach(() => {
    runNowMutate.mockReset();
    state.pending = false;
});

describe("useStageRunDialogs run_now", () => {
    it("sends the run now request for the card", () => {
        const card = runCard("search");
        const { result } = setup();

        result.current.onCommand(card, "run_now");

        expect(runNowMutate).toHaveBeenCalledTimes(1);
        expect(runNowMutate.mock.calls[0]?.[0]).toBe(card);
    });

    it("announces the start once the request succeeds", () => {
        const onAnnounce = vi.fn();
        const { result } = setup(onAnnounce);
        result.current.onCommand(runCard("search"), "run_now");

        runNowMutate.mock.calls[0]?.[1].onSuccess();

        expect(onAnnounce).toHaveBeenCalledTimes(1);
    });

    it("ignores the click while the previous request is pending", () => {
        state.pending = true;
        const { result } = setup();

        result.current.onCommand(runCard("search"), "run_now");

        expect(runNowMutate).not.toHaveBeenCalled();
    });
});
