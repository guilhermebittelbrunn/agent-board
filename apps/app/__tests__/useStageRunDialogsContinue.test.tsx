import { globalTranslations } from "@repo/internationalization/translations/global";
import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { runCard } from "./runCardFixtures";

const { continueMutate, state } = vi.hoisted(() => ({
    continueMutate: vi.fn(),
    state: { pending: false },
}));

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useBoardCardCrud",
    () => ({
        useBoardCardCrud: () => ({
            triggerMutation: { mutate: vi.fn(), isPending: false },
            stopMutation: { mutate: vi.fn(), isPending: false },
            runNowMutation: { mutate: vi.fn(), isPending: false },
            continueMutation: {
                mutate: continueMutate,
                isPending: state.pending,
            },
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
    continueMutate.mockReset();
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

describe("useStageRunDialogs continue", () => {
    it("sends the continue request for the card", () => {
        const card = runCard("search");
        const { result } = setup();

        result.current.onCommand(card, "continue");

        expect(continueMutate).toHaveBeenCalledTimes(1);
        expect(continueMutate.mock.calls[0]?.[0]).toBe(card);
    });

    it("announces the continuation once the request succeeds", () => {
        const card = runCard("search");
        const { result } = setup();
        result.current.onCommand(card, "continue");

        expect(useBoardAnnouncerStore.getState().message).toBe("");
        continueMutate.mock.calls[0]?.[1].onSuccess();

        expect(useBoardAnnouncerStore.getState().message).toBe(
            `${card.title} vai continuar de onde parou.`
        );
    });

    it("ignores the click while the previous request is pending", () => {
        state.pending = true;
        const { result } = setup();

        result.current.onCommand(runCard("search"), "continue");

        expect(continueMutate).not.toHaveBeenCalled();
    });

    it("keeps one command across renders, so memoized cards do not re-render", () => {
        const { result, rerender } = setup();
        const first = result.current.onCommand;

        state.pending = true;
        rerender();

        expect(result.current.onCommand).toBe(first);
        result.current.onCommand(runCard("search"), "continue");
        expect(continueMutate).not.toHaveBeenCalled();
    });
});
