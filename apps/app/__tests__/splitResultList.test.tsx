import { globalTranslations } from "@repo/internationalization/translations/global";
import type { CardDTO } from "@repo/sdk/src/types";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SplitResultList } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/SplitResultList";

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const TITLE = "O pedido virou estas tarefas";
const CREATED_HREF = /\/boards\/b\/cards\/convite-2$/;

const part = (title: string, draftSlug: string | null) => ({
    slug: title.toLowerCase(),
    title,
    summary: "resumo",
    request: null,
    dependsOn: [],
    status: draftSlug === null ? ("dismissed" as const) : ("created" as const),
    draftSlug,
});

const split: NonNullable<CardDTO["split"]> = {
    runId: "r1",
    decidedAt: "2026-12-24T12:00:00.000Z",
    decidedBy: { login: "octo" },
    parts: [part("Convite", "convite-2"), part("Auditoria", null)],
};

const draw = (focusTitle?: boolean) =>
    render(
        <SplitResultList
            boardId="b"
            boardsDictionary={boardsDictionary}
            focusTitle={focusTitle}
            split={split}
        />
    );

afterEach(cleanup);

describe("SplitResultList", () => {
    it("links the parts that became drafts and marks the others as dismissed", () => {
        draw();

        const links = screen.getAllByRole("link");
        expect(links).toHaveLength(1);
        expect(links[0].getAttribute("aria-label")).toBe(
            "Rascunho criado: Convite"
        );
        expect(links[0].getAttribute("href")).toMatch(CREATED_HREF);
        expect(screen.getByText("Dispensada")).toBeTruthy();
    });

    it("leaves focus where it is for someone who only opened the card", () => {
        draw();

        expect(document.activeElement).toBe(document.body);
    });

    it("moves focus to the title for who asked for the drafts", () => {
        draw(true);

        expect(document.activeElement).toBe(
            screen.getByRole("heading", { name: TITLE })
        );
    });
});
