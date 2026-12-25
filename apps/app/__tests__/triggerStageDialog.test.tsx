/** biome-ignore-all lint/style/noMagicNumbers: minutes of the estimate fixtures; naming each one would hide what the case proves. */
import { globalTranslations } from "@repo/internationalization/translations/global";
import {
    MAX_MARKDOWN,
    type StageDurationEstimate,
    type StageExecutorOptions,
} from "@repo/kanban-contract";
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
import { withQueryClient } from "./withQueryClient";

const AUTO_OPTION = /^Automático/;
const LOCAL_OPTION = /^Runner local/;
const { uploadMock } = vi.hoisted(() => ({ uploadMock: vi.fn() }));

vi.mock("@/shared/lib/client", () => ({
    apiClient: { boardDraft: { uploadAttachment: uploadMock } },
}));

const CLOUD_OPTION = /^Nuvem/;

const STAGE_DEFAULT_NOTE = /padrão da etapa:/;
const AGAIN = /de novo/;
const WHAT_TO_CHANGE = /^O que mudar/;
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
    estimate = undefined as StageDurationEstimate | null | undefined,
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
            estimate={estimate}
            executorOptions={executorOptions}
            isLoadingExecutorOptions={isLoadingExecutorOptions}
            isPending={false}
            onCancel={onCancel}
            onConfirm={onConfirm}
            onRequestedExecutorChange={onRequestedExecutorChange}
            request={request}
            requestedExecutor={requestedExecutor}
        />,
        { wrapper: withQueryClient }
    );
    return { onConfirm, onCancel, onRequestedExecutorChange, request };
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
    it("shows the stage's usual duration with the sample count when there is an estimate", () => {
        draw({
            estimate: {
                stageKey: "analyze",
                samples: 12,
                medianMs: 30 * 60_000,
                p80Ms: 42 * 60_000,
            },
        });

        expect(screen.getByText("Duração típica")).toBeTruthy();
        expect(screen.getByText("costuma levar 30–42 min")).toBeTruthy();
        expect(
            screen.getByText(
                "Mediana e p80 das últimas 12 execuções com sucesso."
            )
        ).toBeTruthy();
    });

    it.each([undefined, null])(
        "hides the usual duration when the estimate is %s",
        (estimate) => {
            draw({ estimate });

            expect(screen.queryByText("Duração típica")).toBeNull();
        }
    );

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

    it("keeps the model fields closed, filled with the stage's, and confirms without a change", async () => {
        const { onConfirm } = draw();

        expect(screen.queryByText("Esforço")).toBeNull();
        fireEvent.click(
            screen.getByRole("button", { name: "Trocar modelo e esforço" })
        );
        expect(screen.getByText("Modelo")).toBeTruthy();
        expect(screen.getByText("Esforço")).toBeTruthy();
        expect(screen.queryByText(STAGE_DEFAULT_NOTE)).toBeNull();

        fireEvent.click(
            screen.getByRole("button", { name: "Disparar Análise" })
        );
        await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
        expect(onConfirm.mock.calls[0]?.[0]).toMatchObject({
            model: undefined,
            effort: undefined,
        });
    });

    it("sends the chosen model and effort and shows the stage's as the default", async () => {
        Element.prototype.scrollIntoView = vi.fn();
        const { onConfirm } = draw();

        fireEvent.click(
            screen.getByRole("button", { name: "Trocar modelo e esforço" })
        );
        const [modelSelect] = screen.getAllByRole("combobox");
        fireEvent.keyDown(modelSelect as HTMLElement, { key: "Enter" });
        fireEvent.click(await screen.findByRole("option", { name: "haiku" }));

        expect(await screen.findByText("haiku · alto")).toBeTruthy();
        expect(screen.getByText("padrão da etapa: opus · alto")).toBeTruthy();
        fireEvent.click(
            screen.getByRole("button", { name: "Disparar Análise" })
        );
        await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
        expect(onConfirm.mock.calls[0]?.[0]).toMatchObject({
            model: "haiku",
            effort: undefined,
        });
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
        await waitFor(() =>
            expect(onConfirm).toHaveBeenCalledWith(request, "auto")
        );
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
            expect(onConfirm).toHaveBeenCalledWith(
                {
                    ...request,
                    feedback: "split in two",
                },
                "auto"
            )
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
            expect(onConfirm).toHaveBeenCalledWith(
                {
                    ...request,
                    feedback: undefined,
                },
                "auto"
            )
        );
    });

    it("uploads a picture before confirming and holds the dialog meanwhile", async () => {
        const upload = { finish: (value: unknown) => String(value) as unknown };
        uploadMock.mockReturnValue(
            new Promise((resolve) => {
                upload.finish = resolve;
            })
        );
        const request = {
            card: runCard("search"),
            stageKey: "analyze",
            kind: "rerun",
        } as TriggerRequest;
        const { onConfirm, onCancel } = draw({ request });

        fireEvent.change(
            document.querySelector('input[type="file"]') as HTMLInputElement,
            {
                target: {
                    files: [new File(["x"], "a.png", { type: "image/png" })],
                },
            }
        );
        fireEvent.click(screen.getByRole("button", { name: "Rodar de novo" }));
        await waitFor(() => expect(uploadMock).toHaveBeenCalled());

        fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
        expect(onCancel).not.toHaveBeenCalled();
        upload.finish({ path: "uploads/p/a.png", name: "a.png" });

        await waitFor(() =>
            expect(onConfirm).toHaveBeenCalledWith(
                {
                    ...request,
                    feedback: undefined,
                    feedbackAttachments: [
                        { path: "uploads/p/a.png", name: "a.png" },
                    ],
                },
                "auto"
            )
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
        await waitFor(() =>
            expect(onConfirm).toHaveBeenCalledWith(request, "auto")
        );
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

        it("shows only a placeholder while the options load, and lets the person confirm", async () => {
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
            await waitFor(() =>
                expect(onConfirm).toHaveBeenCalledWith(request, "auto")
            );
        });

        it("reports the choice and confirms with it", async () => {
            const { onConfirm, onRequestedExecutorChange, request } = draw({
                executorOptions: both,
                requestedExecutor: "cloud",
            });

            fireEvent.click(screen.getByRole("radio", { name: LOCAL_OPTION }));
            expect(onRequestedExecutorChange).toHaveBeenCalledWith("local");

            fireEvent.click(
                screen.getByRole("button", { name: "Disparar Análise" })
            );
            await waitFor(() =>
                expect(onConfirm).toHaveBeenCalledWith(request, "cloud")
            );
        });
    });

    const revise = () =>
        draw({
            request: {
                card: runCard("search", { lane: "drafts", stageKey: "spec" }),
                stageKey: "spec",
                kind: "revise",
            },
        });

    it("requires the request when a change is asked", async () => {
        const { onConfirm } = revise();
        const field = screen.getByRole("textbox", { name: WHAT_TO_CHANGE });
        const confirm = screen.getByRole("button", { name: "Pedir mudança" });

        expect(screen.getByText("Pedir mudança nesta tarefa")).toBeTruthy();
        expect(screen.queryByText("O que mudar (opcional)")).toBeNull();
        for (const value of ["", "   "]) {
            fireEvent.change(field, { target: { value } });
            fireEvent.click(confirm);
            expect(
                await screen.findByText("Escreva o que mudar.")
            ).toBeTruthy();
        }
        expect(onConfirm).not.toHaveBeenCalled();

        fireEvent.change(field, { target: { value: "  Tire o item 3  " } });
        fireEvent.click(confirm);
        await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
        expect(onConfirm.mock.calls[0]?.[0]).toMatchObject({
            kind: "revise",
            feedback: "Tire o item 3",
        });
    });
});
