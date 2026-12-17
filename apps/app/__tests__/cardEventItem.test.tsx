import { globalTranslations } from "@repo/internationalization/translations/global";
import type { CardEventViewDTO } from "@repo/sdk/src/types";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/SpecMarkdown",
    () => ({
        SpecMarkdown: ({ markdown }: { markdown: string }) => <p>{markdown}</p>,
    })
);

const { expiredImageAt } = await import("./cardEventFixtures");
const { CardEventItem } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/CardEventItem"
);

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;

const AT = "2026-11-26T10:00:00.000Z";
const EDIT_MENU = /ações do comentário/i;
const DONE_BY = /Feita por octo em/;

const commentEvent = (
    runId: string | null,
    isOwn: boolean
): CardEventViewDTO => ({
    id: "e1",
    boardId: "b",
    cardId: "c",
    stageKey: "analyze",
    lane: "stage",
    author: { kind: "person", userId: "u1", login: "octo" },
    runId,
    isOwn,
    createdAt: AT,
    updatedAt: AT,
    type: "comment",
    markdown: "dividir em duas fatias",
    editedAt: null,
});

const draw = (event: CardEventViewDTO) =>
    render(
        <ul>
            <CardEventItem
                actions={{
                    onEditComment: vi.fn(),
                    onDeleteComment: vi.fn(),
                    canEditComments: true,
                }}
                boardsDictionary={boardsDictionary}
                event={event}
                links={{ owner: "o", name: "n", ref: "main" } as never}
                pendingEventId={null}
            />
        </ul>
    );

const reportEvent = (
    infraPending: string[],
    infraPendingDone: Record<number, { byLogin: string; at: string }> = {}
): CardEventViewDTO => ({
    id: "r1",
    boardId: "b",
    cardId: "c",
    stageKey: "analyze",
    lane: "stage",
    author: { kind: "agent", name: "planejador-tarefa" },
    runId: "run-1",
    isOwn: false,
    createdAt: AT,
    updatedAt: AT,
    type: "report",
    markdown: "### Analyze",
    outcome: "success",
    decisions: [],
    infraPending,
    infraPendingDone,
    decisionReviews: {},
});

afterEach(cleanup);

describe("CardEventItem infrastructure pending", () => {
    it("lists the items of a report as plain text with who marked them", () => {
        draw(
            reportEvent(["Criar a **variável**.", "Publicar a regra."], {
                1: { byLogin: "octo", at: AT },
            })
        );

        expect(screen.getByText("Pendências de infraestrutura")).toBeTruthy();
        expect(screen.getByText("Criar a **variável**.")).toBeTruthy();
        expect(screen.getByText(DONE_BY)).toBeTruthy();
        expect(
            screen.queryByRole("button", { name: "Marcar como feita" })
        ).toBeNull();
    });

    it("shows no section for a report without items", () => {
        draw(reportEvent([]));

        expect(screen.queryByText("Pendências de infraestrutura")).toBeNull();
    });
});

describe("CardEventItem", () => {
    it("titles a comment tied to a run as a request of that run", () => {
        draw(commentEvent("run-1", false));

        expect(screen.getByText("octo pediu nesta execução")).toBeTruthy();
        expect(screen.queryByText("octo comentou")).toBeNull();
    });

    it("keeps the plain comment title when no run is tied to it", () => {
        draw(commentEvent(null, true));

        expect(screen.getByText("octo comentou")).toBeTruthy();
        expect(screen.queryByLabelText(EDIT_MENU)).not.toBeNull();
    });

    it("shows no edit menu on a request even for its author", () => {
        draw(commentEvent("run-1", false));

        expect(screen.queryByLabelText(EDIT_MENU)).toBeNull();
    });
});

describe("CardEventItem with a picture", () => {
    it("shows an expired picture as a chip with no link", () => {
        const { container } = draw(expiredImageAt("i1", 0, "Lista"));

        expect(container.querySelector("a")).toBeNull();
        expect(
            screen.getByText(
                boardsDictionary.cardDetail.artifacts.images.expired
            )
        ).toBeTruthy();
    });
});
