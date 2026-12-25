import { describe, expect, it } from "vitest";
import { PROPOSAL_TITLE_MAX } from "../src/discovery";
import {
    findSimilarSpecs,
    SIMILAR_SPECS_MAX,
    type SimilarSpecCandidate,
} from "../src/similarSpecs";

const card = (
    title: string,
    text?: string,
    proposal: unknown = null
): SimilarSpecCandidate => ({
    title,
    request: text === undefined ? null : { text, proposal },
});

const titles = (text: string, cards: SimilarSpecCandidate[]) =>
    findSimilarSpecs(text, cards).map((match) => match.title);

const SHORTCUTS = "Atalhos de teclado no quadro";
const PADDING_PAST_HEAD = "a ".repeat(PROPOSAL_TITLE_MAX / 2);

describe("findSimilarSpecs", () => {
    it("finds a title typed with other case, accents and punctuation", () => {
        const cards = [card("Notificações no navegador"), card("Tema escuro")];

        expect(titles("  NOTIFICACOES, no navegador!", cards)).toEqual([
            "Notificações no navegador",
        ]);
    });

    it("finds a title of one term or of short words only when typed in full", () => {
        const cards = [card("Notificações"), card("CI da PR")];

        expect(titles("notificacoes", cards)).toEqual(["Notificações"]);
        expect(titles("ci da pr", cards)).toEqual(["CI da PR"]);
        expect(titles("notificações por e-mail", cards)).toEqual([]);
    });

    it("needs both terms of a two-term title, in any order", () => {
        const cards = [card("Tema escuro")];

        expect(titles("escuro como tema", cards)).toEqual(["Tema escuro"]);
        expect(titles("tema", cards)).toEqual([]);
    });

    it("finds a longer title by three of its terms, across plural and verb forms", () => {
        const cards = [card("Agendar notificações dos ciclos do quadro")];

        expect(
            titles("quero uma notificação do ciclo na agenda", cards)
        ).toEqual([cards[0].title]);
        expect(titles("notificação por e-mail", cards)).toEqual([]);
    });

    it("compares with the request of a card whose title is something else", () => {
        const cards = [
            card("Aviso de card parado", "avisar no slack quando parar"),
        ];

        expect(titles("quero avisar no slack quando parar", cards)).toEqual([
            "Aviso de card parado",
        ]);
    });

    it("compares a card born from a proposal by its title only", () => {
        const cards = [
            card("Tema escuro", "exportar números para planilha", { id: "p" }),
        ];

        expect(titles("exportar números para planilha", cards)).toEqual([]);
        expect(titles("tema escuro", cards)).toEqual(["Tema escuro"]);
    });

    it("finds nothing for a new request, an empty text or filler words", () => {
        const cards = [card(SHORTCUTS, "quero usar o teclado")];

        expect(titles("exportar os números para planilha", cards)).toEqual([]);
        expect(titles("", cards)).toEqual([]);
        expect(titles("   \n ", cards)).toEqual([]);
        expect(titles("que com para isso", cards)).toEqual([]);
    });

    it("ignores what comes after the first 140 characters", () => {
        const cards = [card(SHORTCUTS)];

        expect(titles(`${PADDING_PAST_HEAD}${SHORTCUTS}`, cards)).toEqual([]);
        expect(titles(`      ${SHORTCUTS}`, cards)).toEqual([SHORTCUTS]);
    });

    it("keeps at most three, best first, and ties in the order of the list", () => {
        const text = `${SHORTCUTS} do celular`;
        const partial = "Atalhos teclado quadro relógio";
        const cards = [
            card(partial),
            card("Atalhos de teclado"),
            card("Teclado no quadro"),
            card("Atalhos do quadro"),
        ];

        const matches = titles(text, cards);

        expect(matches).toHaveLength(SIMILAR_SPECS_MAX);
        expect(matches).toEqual([
            "Atalhos de teclado",
            "Teclado no quadro",
            "Atalhos do quadro",
        ]);
        expect(titles(text, cards.slice(0, 2))).toEqual([
            "Atalhos de teclado",
            partial,
        ]);
    });

    it("never leaves out the card with the same title", () => {
        const cards = [
            card("Atalhos de teclado"),
            card("Teclado no quadro"),
            card("Atalhos do quadro"),
            card(SHORTCUTS),
        ];

        expect(titles(SHORTCUTS, cards)[0]).toBe(SHORTCUTS);
    });

    it("puts an identical request above partial matches, below the same title", () => {
        const text = "Corrigir o CI de main que quebrou";
        const cards = [
            card("Corrigir main"),
            card("Main quebrou"),
            card("Corrigir o que quebrou"),
            card("Pipeline vermelho", text),
        ];

        expect(titles(text, cards)).toEqual([
            "Pipeline vermelho",
            "Corrigir main",
            "Main quebrou",
        ]);
        expect(titles(text, [...cards, card(text)]).slice(0, 2)).toEqual([
            text,
            "Pipeline vermelho",
        ]);
    });

    it("finds an identical request of a single term", () => {
        const cards = [card("Avisos no navegador", "Notificações")];

        expect(titles("notificacoes", cards)).toEqual(["Avisos no navegador"]);
    });
});
