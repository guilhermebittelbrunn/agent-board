import { globalTranslations } from "@repo/internationalization/translations/global";
import type { BoardViewDTO } from "@repo/sdk/src/types";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runBoard, runCard } from "./runCardFixtures";
import { withQueryClient } from "./withQueryClient";

const { triggerMutate } = vi.hoisted(() => ({ triggerMutate: vi.fn() }));

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useBoardCardCrud",
    () => ({
        useBoardCardCrud: () => ({
            triggerMutation: { mutate: triggerMutate, isPending: false },
            stopMutation: { mutate: vi.fn(), isPending: false },
        }),
    })
);

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useFindBoardStageEstimates",
    () => ({ useFindBoardStageEstimates: () => ({ data: undefined }) })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useListBoardCycles",
    () => ({ useListBoardCycles: () => ({ data: [] }) })
);
vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useFindBoardExecutorOptions",
    () => ({
        useFindBoardExecutorOptions: () => ({
            data: undefined,
            isLoading: false,
            refetch: vi.fn(),
        }),
    })
);

const { StageRunDialogs } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/StageRunDialogs"
);
const { useStageRunDialogStore } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(stores)/stageRunDialogStore"
);

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const FIELD = "O que mudar (opcional)";
const TRIGGER_BUTTON = /^Disparar/;

const openRerun = async () => {
    const card = runCard("search");
    useStageRunDialogStore.getState().requestTrigger({
        card,
        stageKey: "analyze",
        kind: "rerun",
    });
    render(
        <StageRunDialogs
            board={runBoard() as BoardViewDTO}
            boardId="b1"
            boardsDictionary={boardsDictionary}
            cards={[card]}
        />,
        { wrapper: withQueryClient }
    );
    fireEvent.change(screen.getByLabelText(FIELD), {
        target: { value: "split it" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Rodar de novo" }));
    await waitFor(() => expect(triggerMutate).toHaveBeenCalled());
};

beforeEach(() => {
    triggerMutate.mockReset();
    useStageRunDialogStore.setState(
        useStageRunDialogStore.getInitialState(),
        true
    );
});

afterEach(cleanup);

describe("StageRunDialogs trigger", () => {
    it("sends the request text and keeps the dialog and the text when the run is refused", async () => {
        triggerMutate.mockImplementation((_input, options) =>
            options.onError?.(new Error("CARD_RUN_ACTIVE"))
        );

        await openRerun();

        expect(triggerMutate.mock.calls[0][0]).toMatchObject({
            stageKey: "analyze",
            feedback: "split it",
        });
        expect(useStageRunDialogStore.getState().trigger).not.toBeNull();
        expect(
            (screen.getByLabelText(FIELD) as HTMLTextAreaElement).value
        ).toBe("split it");
    });

    it("passes the model chosen in the dialog to the trigger mutation", async () => {
        Element.prototype.scrollIntoView = vi.fn();
        const card = runCard("search");
        useStageRunDialogStore.getState().requestTrigger({
            card,
            stageKey: "analyze",
            kind: "rerun",
        });
        render(
            <StageRunDialogs
                board={runBoard() as BoardViewDTO}
                boardId="b1"
                boardsDictionary={boardsDictionary}
                cards={[card]}
            />,
            { wrapper: withQueryClient }
        );

        fireEvent.click(
            screen.getByRole("button", { name: "Trocar modelo e esforço" })
        );
        const comboboxes = screen.getAllByRole("combobox");
        fireEvent.keyDown(comboboxes[0] as HTMLElement, { key: "Enter" });
        fireEvent.click(await screen.findByRole("option", { name: "haiku" }));
        fireEvent.click(screen.getByRole("button", { name: "Rodar de novo" }));

        await waitFor(() => expect(triggerMutate).toHaveBeenCalled());
        expect(triggerMutate.mock.calls[0][0]).toMatchObject({
            stageKey: "analyze",
            model: "haiku",
        });
    });

    it("closes the dialog when the run starts", async () => {
        triggerMutate.mockImplementation((_input, options) =>
            options.onSuccess({ run: { status: "queued" } })
        );

        await openRerun();

        expect(useStageRunDialogStore.getState().trigger).toBeNull();
    });

    it("keeps the dialog and the text when a card dragged back is refused", async () => {
        triggerMutate.mockImplementation((_input, options) =>
            options.onError?.(new Error("CARD_RUN_ACTIVE"))
        );
        const card = runCard("search", { stageKey: "develop" });
        useStageRunDialogStore.getState().requestTrigger({
            card,
            stageKey: "analyze",
            kind: "drag",
        });
        render(
            <StageRunDialogs
                board={runBoard() as BoardViewDTO}
                boardId="b1"
                boardsDictionary={boardsDictionary}
                cards={[card]}
            />,
            { wrapper: withQueryClient }
        );
        fireEvent.change(screen.getByLabelText(FIELD), {
            target: { value: "back to analysis" },
        });
        fireEvent.click(screen.getByRole("button", { name: TRIGGER_BUTTON }));
        await waitFor(() => expect(triggerMutate).toHaveBeenCalled());

        expect(useStageRunDialogStore.getState().trigger).not.toBeNull();
        expect(
            (screen.getByLabelText(FIELD) as HTMLTextAreaElement).value
        ).toBe("back to analysis");
    });
});
