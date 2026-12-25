import { globalTranslations } from "@repo/internationalization/translations/global";
import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { runCard } from "./runCardFixtures";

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
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useFindBoardStageEstimates",
    () => ({ useFindBoardStageEstimates: () => ({ data: undefined }) })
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
const { useBoardAnnouncerStore } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(stores)/boardAnnouncerStore"
);
const { useStageRunDialogStore } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(stores)/stageRunDialogStore"
);

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;

const setup = () =>
    renderHook(() => useStageRunDialogs({ boardId: "b1", boardsDictionary }));

beforeEach(() => {
    runNowMutate.mockReset();
    state.pending = false;
    useBoardAnnouncerStore.setState(
        useBoardAnnouncerStore.getInitialState(),
        true
    );
    useStageRunDialogStore.setState(
        useStageRunDialogStore.getInitialState(),
        true
    );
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
        const card = runCard("search");
        const { result } = setup();
        result.current.onCommand(card, "run_now");

        expect(useBoardAnnouncerStore.getState().message).toBe("");
        runNowMutate.mock.calls[0]?.[1].onSuccess();

        expect(useBoardAnnouncerStore.getState().message).toContain(card.title);
    });

    it("ignores the click while the previous request is pending", () => {
        state.pending = true;
        const { result } = setup();

        result.current.onCommand(runCard("search"), "run_now");

        expect(runNowMutate).not.toHaveBeenCalled();
    });

    it("keeps one command across renders, so memoized cards do not re-render", () => {
        const { result, rerender } = setup();
        const first = result.current.onCommand;

        state.pending = true;
        rerender();

        expect(result.current.onCommand).toBe(first);
        result.current.onCommand(runCard("search"), "run_now");
        expect(runNowMutate).not.toHaveBeenCalled();
    });

    it("opens the stop and the trigger confirmations through the store", () => {
        const card = runCard("search");
        const { result } = setup();

        result.current.onCommand(card, "stop");
        expect(useStageRunDialogStore.getState().stopCard).toBe(card);

        result.current.onCommand(card, "rerun");
        expect(useStageRunDialogStore.getState().trigger).toEqual({
            card,
            stageKey: card.stageKey,
            kind: "rerun",
        });

        result.current.onCommand(card, "revise");
        expect(useStageRunDialogStore.getState().trigger?.kind).toBe("revise");
    });
});
