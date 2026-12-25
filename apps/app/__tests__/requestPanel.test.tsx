import { globalTranslations } from "@repo/internationalization/translations/global";
import type { CardDTO } from "@repo/sdk/src/types";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { runCard } from "./runCardFixtures";

vi.mock("@/shared/lib/client", () => ({ apiClient: {} }));

const { RequestPanel } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/RequestPanel"
);

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const ORIGIN_HREF = /\/boards\/b\/cards\/busca#card-event-ev1$/;
const ORIGIN_TEXT = /Sugerida no card/;
const ORIGINAL_HREF = /\/boards\/b\/cards\/grande$/;
const DEPENDENCY_HREF = /\/boards\/b\/cards\/convite$/;
const precedes = (first: Node, second: Node) =>
    first.compareDocumentPosition(second) === Node.DOCUMENT_POSITION_FOLLOWING;
const links = { owner: "o", name: "r", ref: "main", documentPath: "" };

const card = (followup: NonNullable<CardDTO["request"]>["followup"]) =>
    runCard("aviso-no-slack", {
        boardId: "b",
        request: {
            text: "Quero aviso no Slack",
            attachments: [],
            requestedBy: { userId: "u1", login: "octo" },
            requestedAt: "2026-11-27T08:00:00.000Z",
            proposal: null,
            followup,
        },
    });

const draw = (followup: NonNullable<CardDTO["request"]>["followup"]) =>
    render(
        <RequestPanel
            boardsDictionary={boardsDictionary}
            card={card(followup)}
            links={links}
        />
    );

afterEach(cleanup);

describe("RequestPanel origin", () => {
    it("puts the origin link below the request heading and before the text", () => {
        draw({
            cardSlug: "busca",
            cardTitle: "Busca de cards",
            eventId: "ev1",
        });

        const heading = screen.getByRole("heading", {
            name: boardsDictionary.drafts.detail.request,
        });
        const link = screen.getByRole("link", {
            name: "Sugerida no card Busca de cards",
        });
        const text = screen.getByText("Quero aviso no Slack");

        expect(link.getAttribute("href")).toMatch(ORIGIN_HREF);
        expect(precedes(heading, link)).toBe(true);
        expect(precedes(link, text)).toBe(true);
    });

    it("shows no origin when the draft was not suggested", () => {
        draw(null);

        expect(screen.queryByText(ORIGIN_TEXT)).toBeNull();
    });
});

describe("RequestPanel of a part of a split request", () => {
    it("links the original, the parts it depends on and names the ones left out", () => {
        const base = card(null);
        render(
            <RequestPanel
                boardsDictionary={boardsDictionary}
                card={{
                    ...base,
                    request: {
                        ...(base.request as NonNullable<CardDTO["request"]>),
                        split: {
                            cardSlug: "grande",
                            cardTitle: "Pedido grande",
                            part: 2,
                            total: 2,
                            dependsOn: [{ slug: "convite", title: "Convite" }],
                            missing: ["Auditoria", "Relatório"],
                        },
                    },
                }}
                links={links}
            />
        );

        const original = screen.getByRole("link", {
            name: "Parte 2 de 2 de Pedido grande",
        });
        expect(original.getAttribute("href")).toMatch(ORIGINAL_HREF);
        const dependency = screen.getByRole("link", { name: "Convite" });
        expect(dependency.getAttribute("href")).toMatch(DEPENDENCY_HREF);
        expect(
            screen.getByText("Ficou fora da divisão: Auditoria, Relatório")
        ).toBeTruthy();
    });
});
