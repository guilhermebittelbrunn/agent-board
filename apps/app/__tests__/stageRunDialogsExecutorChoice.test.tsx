import { globalTranslations } from "@repo/internationalization/translations/global";
import type { BoardViewDTO } from "@repo/sdk/src/types";
import {
    act,
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runBoard, runCard } from "./runCardFixtures";
import { withQueryClient } from "./withQueryClient";

const AUTO_OPTION = /^Automático/;
const CLOUD_OPTION = /^Nuvem/;

const { mutateMock, refetchMock } = vi.hoisted(() => ({
    mutateMock: vi.fn(),
    refetchMock: vi.fn(),
}));

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useBoardCardCrud",
    () => ({
        useBoardCardCrud: () => ({
            triggerMutation: { mutate: mutateMock, isPending: false },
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
            data: {
                stages: { analyze: { local: "ready", cloud: true } },
                discovery: { local: "ready", cloud: true },
            },
            isLoading: false,
            refetch: refetchMock,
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

const choiceRefused = {
    response: {
        status: 409,
        data: { error: { code: "RUN_EXECUTOR_CHOICE_UNAVAILABLE" } },
    },
};

const open = () => {
    render(
        <StageRunDialogs
            board={{ ...runBoard(), id: "b1" } as BoardViewDTO}
            boardId="b1"
            boardsDictionary={boardsDictionary}
            cards={[]}
        />,
        { wrapper: withQueryClient }
    );
    act(() => {
        useStageRunDialogStore.getState().requestTrigger({
            card: runCard("search", { lane: "tasks", stageKey: null }),
            stageKey: "analyze",
            kind: "drag",
        });
    });
};

const confirm = async () => {
    fireEvent.click(screen.getByRole("button", { name: "Disparar Análise" }));
    await waitFor(() => expect(mutateMock).toHaveBeenCalled());
};

const checked = (name: RegExp) =>
    screen.getByRole("radio", { name }).getAttribute("aria-checked");

beforeEach(() => {
    mutateMock.mockReset();
    refetchMock.mockReset();
    useStageRunDialogStore.setState(
        useStageRunDialogStore.getInitialState(),
        true
    );
});

afterEach(cleanup);

describe("StageRunDialogs executor choice", () => {
    it("sends the chosen executor with the trigger", async () => {
        open();

        fireEvent.click(screen.getByRole("radio", { name: CLOUD_OPTION }));
        await confirm();

        expect(mutateMock.mock.calls[0]?.[0]).toMatchObject({
            stageKey: "analyze",
            requestedExecutor: "cloud",
        });
    });

    it("keeps the dialog open, goes back to Automático and reads the options again when the choice is refused", async () => {
        open();
        fireEvent.click(screen.getByRole("radio", { name: CLOUD_OPTION }));
        await confirm();

        act(() => mutateMock.mock.calls[0]?.[1].onError(choiceRefused));

        expect(useStageRunDialogStore.getState().trigger).not.toBeNull();
        expect(checked(AUTO_OPTION)).toBe("true");
        expect(refetchMock).toHaveBeenCalledTimes(1);
    });

    it("keeps the dialog open on any other error without reading the options again", async () => {
        open();
        await confirm();

        act(() =>
            mutateMock.mock.calls[0]?.[1].onError({
                response: { status: 500, data: { error: { code: "X" } } },
            })
        );

        expect(useStageRunDialogStore.getState().trigger).not.toBeNull();
        expect(refetchMock).not.toHaveBeenCalled();
    });
});
