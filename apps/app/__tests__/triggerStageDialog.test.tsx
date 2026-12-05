import { globalTranslations } from "@repo/internationalization/translations/global";
import type { StageExecutorOptions } from "@repo/kanban-contract";
import type { CycleDTO } from "@repo/sdk/src/types";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
    type TriggerRequest,
    TriggerStageDialog,
} from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/TriggerStageDialog";
import { runBoard, runCard } from "./runCardFixtures";

const AUTO_OPTION = /^Automático/;
const LOCAL_OPTION = /^Runner local/;
const CLOUD_OPTION = /^Nuvem/;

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
    executorOptions = undefined as StageExecutorOptions | undefined,
    isLoadingExecutorOptions = false,
    requestedExecutor = "auto" as "auto" | "local" | "cloud",
} = {}) => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const onRequestedExecutorChange = vi.fn();
    render(
        <TriggerStageDialog
            board={board}
            boardsDictionary={boardsDictionary}
            cards={cards}
            cycles={cycles}
            executorOptions={executorOptions}
            isLoadingExecutorOptions={isLoadingExecutorOptions}
            isPending={false}
            onCancel={onCancel}
            onConfirm={onConfirm}
            onRequestedExecutorChange={onRequestedExecutorChange}
            request={request}
            requestedExecutor={requestedExecutor}
        />
    );
    return { onConfirm, onCancel, onRequestedExecutorChange, request };
};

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

    it("triggers on confirm and does nothing on cancel", () => {
        const { onConfirm, onCancel, request } = draw();

        fireEvent.click(
            screen.getByRole("button", { name: "Cancelar e voltar o card" })
        );
        expect(onCancel).toHaveBeenCalledTimes(1);
        expect(onConfirm).not.toHaveBeenCalled();

        fireEvent.click(
            screen.getByRole("button", { name: "Disparar Análise" })
        );
        expect(onConfirm).toHaveBeenCalledWith(request, "auto");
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

    it("still triggers on confirm with the cycle warning on screen", () => {
        const { onConfirm, request } = draw({
            cycles: [cycleOf("running", "pending")],
        });

        fireEvent.click(
            screen.getByRole("button", { name: "Disparar Análise" })
        );
        expect(onConfirm).toHaveBeenCalledWith(request, "auto");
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

    describe("where the stage runs", () => {
        const both: StageExecutorOptions = { local: "ready", cloud: true };

        it("offers the three options with Automático checked when both executors serve", () => {
            draw({ executorOptions: both });

            const radios = screen.getAllByRole("radio");
            expect(radios.map((radio) => radio.nextSibling)).toBeDefined();
            expect(
                screen.getByRole("radio", { name: AUTO_OPTION })
            ).toBeTruthy();
            expect(
                screen.getByRole("radio", { name: LOCAL_OPTION })
            ).toBeTruthy();
            expect(
                screen.getByRole("radio", { name: CLOUD_OPTION })
            ).toBeTruthy();
            expect(
                screen
                    .getByRole("radio", { name: AUTO_OPTION })
                    .getAttribute("aria-checked")
            ).toBe("true");
            expect(
                screen.queryByText("Executor de teste: o resultado é simulado.")
            ).toBeNull();
        });

        it("warns on the local option when every runner is busy", () => {
            draw({ executorOptions: { local: "busy", cloud: true } });

            expect(
                screen.getByText(
                    "Seus runners estão ocupados: a etapa espera uma vaga."
                )
            ).toBeTruthy();
        });

        it("hides the picker and keeps today's line when one executor serves", () => {
            draw({ executorOptions: { local: "ready", cloud: false } });

            expect(screen.queryByRole("radio")).toBeNull();
            expect(
                screen.getByText("Executor de teste: o resultado é simulado.")
            ).toBeTruthy();
        });

        it("shows only a placeholder while the options load, and lets the person confirm", () => {
            const { onConfirm, request } = draw({
                isLoadingExecutorOptions: true,
            });

            expect(screen.queryByRole("radio")).toBeNull();
            expect(
                screen.queryByText("Executor de teste: o resultado é simulado.")
            ).toBeNull();
            fireEvent.click(
                screen.getByRole("button", { name: "Disparar Análise" })
            );
            expect(onConfirm).toHaveBeenCalledWith(request, "auto");
        });

        it("reports the choice and confirms with it", () => {
            const { onConfirm, onRequestedExecutorChange, request } = draw({
                executorOptions: both,
                requestedExecutor: "cloud",
            });

            fireEvent.click(screen.getByRole("radio", { name: LOCAL_OPTION }));
            expect(onRequestedExecutorChange).toHaveBeenCalledWith("local");

            fireEvent.click(
                screen.getByRole("button", { name: "Disparar Análise" })
            );
            expect(onConfirm).toHaveBeenCalledWith(request, "cloud");
        });
    });
});
