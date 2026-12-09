import { globalTranslations } from "@repo/internationalization/translations/global";
import type { CardDTO } from "@repo/sdk/src/types";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DiscardCardDialog } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/DiscardCardDialog";
import type { DiscardRequest } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/discardCards";

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;

const card = (slug: string) =>
    ({ slug, id: slug, title: `Título ${slug}` }) as CardDTO;
const plainBoard = { config: { discard: {}, stages: [] } } as never;
const viaBoard = {
    config: {
        discard: { via: "record" },
        stages: [{ key: "record", column: "Registro" }],
    },
} as never;

const show = (
    request: DiscardRequest,
    board = plainBoard,
    onConfirm = vi.fn()
) => {
    render(
        <DiscardCardDialog
            board={board}
            boardsDictionary={boardsDictionary}
            isPending={false}
            onCancel={vi.fn()}
            onConfirm={onConfirm}
            request={request}
        />
    );
    return onConfirm;
};

const AGENT_RUNS = /serão 2 execuções de agente/;

afterEach(cleanup);

describe("DiscardCardDialog", () => {
    it("opens with the initial reason and confirms the edited text", async () => {
        const onConfirm = show({
            cards: [card("a")],
            initialReason: "Status x fora do fluxo do board",
            outcome: null,
        });

        const field = screen.getByLabelText("Motivo") as HTMLTextAreaElement;
        expect(field.value).toBe("Status x fora do fluxo do board");
        fireEvent.change(field, { target: { value: "outro motivo" } });
        fireEvent.click(screen.getByRole("button", { name: "Descartar" }));

        await waitFor(() =>
            expect(onConfirm).toHaveBeenCalledWith([card("a")], "outro motivo")
        );
    });

    it("does not confirm an erased reason", async () => {
        const onConfirm = show({
            cards: [card("a")],
            initialReason: "x",
            outcome: null,
        });

        fireEvent.change(screen.getByLabelText("Motivo"), {
            target: { value: " " },
        });
        fireEvent.click(screen.getByRole("button", { name: "Descartar" }));

        expect(await screen.findByText("Escreva o motivo.")).toBeTruthy();
        expect(onConfirm).not.toHaveBeenCalled();
    });

    it("says how many agent runs a batch starts when the board records discards", () => {
        show(
            {
                cards: [card("a"), card("b")],
                initialReason: "x",
                outcome: null,
            },
            viaBoard
        );

        expect(screen.getByText("Descartar 2 tarefas")).toBeTruthy();
        expect(screen.getByText(AGENT_RUNS)).toBeTruthy();
    });

    it("lists what stayed after a partial batch", () => {
        show({
            cards: [card("b")],
            initialReason: "x",
            outcome: {
                discarded: 1,
                total: 2,
                refused: [
                    { card: card("b"), message: "Há uma execução ativa" },
                ],
            },
        });

        expect(
            screen.getByText("1 de 2 foram para Descartados. Estas ficaram:")
        ).toBeTruthy();
        expect(
            screen.getByText("Título b: Há uma execução ativa")
        ).toBeTruthy();
    });
});
