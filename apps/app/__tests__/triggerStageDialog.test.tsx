import { globalTranslations } from "@repo/internationalization/translations/global";
import { MAX_MARKDOWN } from "@repo/kanban-contract";
import type { CycleDTO } from "@repo/sdk/src/types";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
    type TriggerRequest,
    TriggerStageDialog,
} from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/TriggerStageDialog";
import { runBoard, runCard } from "./runCardFixtures";

const AGAIN = /de novo/;
const DROPPED = /soltou/;

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;

const draw = ({
    request = {
        card: runCard("search", { lane: "tasks", stageKey: null }),
        stageKey: "analyze",
        kind: "drag",
    } as TriggerRequest,
    board = runBoard(),
    cards = [] as ReturnType<typeof runCard>[],
    cycles = [] as CycleDTO[],
} = {}) => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    render(
        <TriggerStageDialog
            board={board}
            boardsDictionary={boardsDictionary}
            cards={cards}
            cycles={cycles}
            isPending={false}
            onCancel={onCancel}
            onConfirm={onConfirm}
            request={request}
        />
    );
    return { onConfirm, onCancel, request };
};

const FIELD_CAP = /max-h-40.*overflow-y-auto/;
const DIALOG_CAP = /max-h-\[calc\(100dvh-2rem\)\].*overflow-y-auto/;

const CYCLE_WARNING = /está na fila de um ciclo/;

const cycleOf = (
    status: CycleDTO["status"],
    itemStatus: CycleDTO["items"][number]["status"]
) =>
    ({
        id: "c1",
        status,
        items: [{ slug: "search", title: "Search", status: itemStatus }],
    }) as CycleDTO;

afterEach(cleanup);

describe("TriggerStageDialog", () => {
    it("shows the command with the slug, the model, the card's branch and the turn limit", () => {
        draw();

        expect(screen.getByText("Disparar a etapa Análise?")).toBeTruthy();
        expect(screen.getByText("/analyze search")).toBeTruthy();
        expect(screen.getByText("opus · alto")).toBeTruthy();
        expect(screen.getByText("feat/search")).toBeTruthy();
        expect(screen.getByText("200 turnos")).toBeTruthy();
        expect(
            screen.getByText("Executor de teste: o resultado é simulado.")
        ).toBeTruthy();
    });

    it("warns that the card waits when the column is at its limit", () => {
        draw({
            board: runBoard({
                stageSettings: {
                    analyze: { wipLimit: 1, approvalGate: false },
                },
            }),
            cards: [runCard("busy", { state: "running", activeRunId: "r1" })],
        });

        expect(
            screen.getByText(
                "A coluna Análise já tem o máximo de cards rodando (1). O card entra na fila e começa quando uma vaga abrir."
            )
        ).toBeTruthy();
    });

    it("triggers on confirm and does nothing on cancel", async () => {
        const { onConfirm, onCancel, request } = draw();

        fireEvent.click(
            screen.getByRole("button", { name: "Cancelar e voltar o card" })
        );
        expect(onCancel).toHaveBeenCalledTimes(1);
        expect(onConfirm).not.toHaveBeenCalled();

        fireEvent.click(
            screen.getByRole("button", { name: "Disparar Análise" })
        );
        await waitFor(() => expect(onConfirm).toHaveBeenCalledWith(request));
    });

    it("titles a rerun and an approval for what they do", () => {
        const card = runCard("search");
        draw({ request: { card, stageKey: "analyze", kind: "rerun" } });
        expect(screen.getByText("Rodar Análise de novo?")).toBeTruthy();

        cleanup();
        draw({ request: { card, stageKey: "develop", kind: "approve" } });
        expect(
            screen.getByText("Aprovar e seguir para Executando?")
        ).toBeTruthy();
        expect(
            screen.getByRole("button", { name: "Aprovar e seguir" })
        ).toBeTruthy();
        expect(screen.queryByText(AGAIN)).toBeNull();
    });

    it("describes the move without assuming it was a drag", () => {
        draw();

        expect(screen.queryByText(DROPPED)).toBeNull();
        expect(
            screen.getByText(
                "“Título search” entra em Análise. O agente roda a etapa na branch do card e escreve o resultado no card."
            )
        ).toBeTruthy();
    });

    it("asks what to change on a rerun and sends the trimmed text", async () => {
        const request = {
            card: runCard("search"),
            stageKey: "analyze",
            kind: "rerun",
        } as TriggerRequest;
        const { onConfirm } = draw({ request });

        fireEvent.change(screen.getByLabelText("O que mudar (opcional)"), {
            target: { value: "  split in two  " },
        });
        fireEvent.click(screen.getByRole("button", { name: "Rodar de novo" }));

        await waitFor(() =>
            expect(onConfirm).toHaveBeenCalledWith({
                ...request,
                feedback: "split in two",
            })
        );
    });

    it("confirms a rerun without text as before", async () => {
        const request = {
            card: runCard("search"),
            stageKey: "analyze",
            kind: "rerun",
        } as TriggerRequest;
        const { onConfirm } = draw({ request });

        fireEvent.click(screen.getByRole("button", { name: "Rodar de novo" }));

        await waitFor(() =>
            expect(onConfirm).toHaveBeenCalledWith({
                ...request,
                feedback: undefined,
            })
        );
    });

    it("shows the field when a card goes back and hides it going forward or from Tasks", () => {
        const label = "O que mudar (opcional)";
        draw({
            request: {
                card: runCard("search", { stageKey: "review" }),
                stageKey: "develop",
                kind: "drag",
            },
        });
        expect(screen.getByLabelText(label)).toBeTruthy();

        cleanup();
        draw({
            request: {
                card: runCard("search", { stageKey: "develop" }),
                stageKey: "review",
                kind: "drag",
            },
        });
        expect(screen.queryByLabelText(label)).toBeNull();

        cleanup();
        draw();
        expect(screen.queryByLabelText(label)).toBeNull();

        cleanup();
        draw({
            request: {
                card: runCard("search"),
                stageKey: "develop",
                kind: "approve",
            },
        });
        expect(screen.queryByLabelText(label)).toBeNull();
    });

    it("shows the size error on the field and does not confirm", async () => {
        const { onConfirm } = draw({
            request: {
                card: runCard("search"),
                stageKey: "analyze",
                kind: "rerun",
            },
        });

        fireEvent.change(screen.getByLabelText("O que mudar (opcional)"), {
            target: { value: "x".repeat(MAX_MARKDOWN + 1) },
        });
        fireEvent.click(screen.getByRole("button", { name: "Rodar de novo" }));

        expect(
            await screen.findByText("O pedido passa de 20000 caracteres.")
        ).toBeTruthy();
        expect(onConfirm).not.toHaveBeenCalled();
    });

    it("caps the height of the request field and lets the dialog scroll", () => {
        draw({
            request: {
                card: runCard("search"),
                stageKey: "analyze",
                kind: "rerun",
            },
        });

        expect(
            screen.getByLabelText("O que mudar (opcional)").className
        ).toMatch(FIELD_CAP);
        expect(screen.getByRole("dialog").className).toMatch(DIALOG_CAP);
    });

    it("warns when the card waits in the queue of an active cycle", () => {
        draw({ cycles: [cycleOf("running", "pending")] });

        expect(screen.getByText(CYCLE_WARNING)).toBeTruthy();
    });

    it("warns on a rerun of a card still pending in a cycle", () => {
        draw({
            cycles: [cycleOf("queued", "pending")],
            request: {
                card: runCard("search"),
                stageKey: "analyze",
                kind: "rerun",
            },
        });

        expect(screen.getByText(CYCLE_WARNING)).toBeTruthy();
    });

    it("still triggers on confirm with the cycle warning on screen", async () => {
        const { onConfirm, request } = draw({
            cycles: [cycleOf("running", "pending")],
        });

        fireEvent.click(
            screen.getByRole("button", { name: "Disparar Análise" })
        );
        await waitFor(() => expect(onConfirm).toHaveBeenCalledWith(request));
    });

    it("does not warn once the item started or the cycle ended", () => {
        draw({ cycles: [cycleOf("running", "running")] });
        expect(screen.queryByText(CYCLE_WARNING)).toBeNull();

        cleanup();
        draw({ cycles: [cycleOf("finished", "pending")] });
        expect(screen.queryByText(CYCLE_WARNING)).toBeNull();
    });

    it("does not warn for a card that the cycle already runs", () => {
        draw({
            cycles: [cycleOf("running", "pending")],
            request: {
                card: runCard("search", { cycleId: "c1" }),
                stageKey: "analyze",
                kind: "rerun",
            },
        });

        expect(screen.queryByText(CYCLE_WARNING)).toBeNull();
    });
});
