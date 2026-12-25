import { globalTranslations } from "@repo/internationalization/translations/global";
import {
    CARD_ACTIONS,
    type CardAction,
    type RunModelChoice,
} from "@repo/kanban-contract";
import type { CardEventViewDTO } from "@repo/sdk/src/types";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CardEventItem } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardEventItem";

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;

const actionEvent = (
    action: CardAction,
    lane: CardEventViewDTO["lane"] = "stage",
    requestedExecutor: "local" | "cloud" | null = null,
    modelOverride: RunModelChoice | null = null
): CardEventViewDTO => ({
    id: "e1",
    boardId: "b",
    cardId: "b__login",
    stageKey: lane === "stage" ? "develop" : null,
    lane,
    author: { kind: "person", userId: "u1", login: "joao-pm" },
    runId: null,
    type: "action",
    action,
    requestedExecutor,
    modelOverride,
    infraPendingText: null,
    suggestion: null,
    createdAt: "2026-12-02T15:40:00.000Z",
    updatedAt: "2026-12-02T15:40:00.000Z",
    isOwn: false,
});

const renderEvent = (event: CardEventViewDTO) =>
    render(
        <ol>
            <CardEventItem
                actions={{
                    onEditComment: () => Promise.resolve(),
                    onDeleteComment: vi.fn(),
                    canEditComments: false,
                    suggestions: {
                        canDecide: false,
                        pendingKey: null,
                        onDraft: vi.fn(),
                        onDismiss: vi.fn(),
                    },
                }}
                boardsDictionary={boardsDictionary}
                event={event}
                links={{ owner: "o", name: "n", ref: "main" } as never}
                pendingEventId={null}
            />
        </ol>
    );

const OUT_OF_STAGE_DEFAULT = /fora do padrão da etapa/;

afterEach(cleanup);

const EXPECTED: Record<CardAction, string> = {
    move: "joao-pm moveu para Tarefas",
    trigger: "joao-pm disparou a etapa",
    rerun: "joao-pm rodou a etapa de novo",
    continue_stage: "joao-pm continuou a etapa",
    approve_stage: "joao-pm aprovou a etapa",
    stop: "joao-pm parou a etapa",
    approve_spec: "joao-pm aprovou a tarefa",
    discard_spec: "joao-pm descartou a tarefa",
    spec_split: "joao-pm dividiu o pedido em tarefas",
    infra_pending_done:
        "joao-pm marcou uma pendência de infraestrutura como feita",
    infra_pending_reopened: "joao-pm reabriu uma pendência de infraestrutura",
    suggestion_drafted: "joao-pm criou um rascunho a partir de uma sugestão",
    suggestion_dismissed: "joao-pm dispensou uma sugestão",
};

describe("CardEventItem action events", () => {
    it("shows the infrastructure item an action refers to", () => {
        renderEvent({
            ...actionEvent("infra_pending_done", "tasks"),
            infraPendingText: "Criar a variável.",
        } as CardEventViewDTO);

        expect(screen.getByText("Criar a variável.")).toBeTruthy();
    });

    it("shows the suggestion an action refers to and links to its draft", () => {
        renderEvent({
            ...actionEvent("suggestion_drafted", "tasks"),
            suggestion: {
                title: "Corrigir o toast",
                draftSlug: "corrigir-o-toast",
            },
        } as CardEventViewDTO);

        expect(screen.getByText("Corrigir o toast")).toBeTruthy();
        expect(
            screen
                .getByRole("link", { name: "Abrir rascunho" })
                .getAttribute("href")
        ).toContain("/boards/b/cards/corrigir-o-toast");
    });

    it("shows a dismissed suggestion's title without a link", () => {
        renderEvent({
            ...actionEvent("suggestion_dismissed", "tasks"),
            suggestion: { title: "Corrigir o toast", draftSlug: null },
        } as CardEventViewDTO);

        expect(screen.getByText("Corrigir o toast")).toBeTruthy();
        expect(screen.queryByRole("link")).toBeNull();
    });

    it.each(CARD_ACTIONS)("reads %s with the author's login", (action) => {
        renderEvent(actionEvent(action, "tasks"));

        expect(screen.getByText(EXPECTED[action])).toBeTruthy();
    });

    it.each([
        ["trigger", "local", "joao-pm disparou a etapa no runner local"],
        ["trigger", "cloud", "joao-pm disparou a etapa na nuvem"],
        ["rerun", "cloud", "joao-pm rodou a etapa de novo na nuvem"],
        [
            "approve_stage",
            "local",
            "joao-pm aprovou a etapa para rodar no runner local",
        ],
    ] as const)(
        "says where a %s asked for %s ran",
        (action, executor, text) => {
            renderEvent(actionEvent(action, "stage", executor));

            expect(screen.getByText(text)).toBeTruthy();
        }
    );

    it("keeps the plain sentence for an action with no executor sentence", () => {
        renderEvent(actionEvent("stop", "stage", "cloud"));

        expect(screen.getByText("joao-pm parou a etapa")).toBeTruthy();
    });

    it("badges an action that changed the model and says nothing without it", () => {
        renderEvent(
            actionEvent("rerun", "stage", null, {
                model: "opus",
                effort: "high",
            })
        );
        expect(
            screen.getByText("opus · esforço alto, fora do padrão da etapa")
        ).toBeTruthy();

        cleanup();
        renderEvent(actionEvent("rerun"));
        expect(screen.queryByText(OUT_OF_STAGE_DEFAULT)).toBeNull();
    });

    it("names Done as the destination of a move into Done", () => {
        renderEvent(actionEvent("move", "done"));

        expect(screen.getByText("joao-pm moveu para Concluído")).toBeTruthy();
    });
});
