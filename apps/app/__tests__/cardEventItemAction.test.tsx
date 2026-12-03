import { globalTranslations } from "@repo/internationalization/translations/global";
import { CARD_ACTIONS, type CardAction } from "@repo/kanban-contract";
import type { CardEventViewDTO } from "@repo/sdk/src/types";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CardEventItem } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardEventItem";

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;

const actionEvent = (
    action: CardAction,
    lane: CardEventViewDTO["lane"] = "stage"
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
                }}
                boardsDictionary={boardsDictionary}
                event={event}
                links={{ owner: "o", name: "n", ref: "main" } as never}
                pendingEventId={null}
            />
        </ol>
    );

afterEach(cleanup);

const EXPECTED: Record<CardAction, string> = {
    move: "joao-pm moveu para Tarefas",
    trigger: "joao-pm disparou a etapa",
    rerun: "joao-pm rodou a etapa de novo",
    approve_stage: "joao-pm aprovou a etapa",
    stop: "joao-pm parou a etapa",
    approve_spec: "joao-pm aprovou a tarefa",
    discard_spec: "joao-pm descartou a tarefa",
};

describe("CardEventItem action events", () => {
    it.each(CARD_ACTIONS)("reads %s with the author's login", (action) => {
        renderEvent(actionEvent(action, "tasks"));

        expect(screen.getByText(EXPECTED[action])).toBeTruthy();
    });

    it("names Done as the destination of a move into Done", () => {
        renderEvent(actionEvent("move", "done"));

        expect(screen.getByText("joao-pm moveu para Concluído")).toBeTruthy();
    });
});
