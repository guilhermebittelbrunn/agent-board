import { globalTranslations } from "@repo/internationalization/translations/global";
import type { CardDTO, CycleDTO, DiscoveryDTO } from "@repo/sdk/src/types";
import { describe, expect, it } from "vitest";
import {
    type BoardSearchItem,
    cardColumnLabel,
    cardSearchItems,
    cycleSearchItems,
    discoverySearchItems,
    filterSearchItems,
    normalizeSearchText,
    SEARCH_LIMIT_EMPTY,
    SEARCH_LIMIT_QUERY,
    type SearchItemContext,
} from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/boardSearchItems";
import { discoveryStatusText } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/discoveryLabels";

const TOTAL_ITEMS = 12;
const PAD_WIDTH = 2;

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const config = {
    stages: [{ key: "analyze", column: "Analisando" }],
} as unknown as SearchItemContext["config"];

const context: SearchItemContext = {
    boardsDictionary,
    config,
    columnColors: { tasks: "teal" },
    formatDateTime: (iso) => `em ${iso}`,
    href: (kind, key) => `/${kind}/${key}`,
};

const card = (overrides: Partial<CardDTO> = {}): CardDTO =>
    ({
        slug: "busca",
        title: "Busca no board",
        lane: "tasks",
        ready: true,
        stageKey: null,
        updatedAt: "2026-12-01T10:00:00.000Z",
        ...overrides,
    }) as CardDTO;

const discovery = (overrides: Partial<DiscoveryDTO> = {}): DiscoveryDTO =>
    ({
        id: "d1",
        status: "done",
        focus: "product",
        context: "Melhorar a confiança",
        counts: { proposals: 3, pending: 0, accepted: 3, discarded: 0 },
        createdAt: "2026-12-01T10:00:00.000Z",
        ...overrides,
    }) as DiscoveryDTO;

const cycle = (overrides: Partial<CycleDTO> = {}): CycleDTO =>
    ({
        id: "c1",
        status: "running",
        items: [
            { slug: "alpha", title: "Primeira spec" },
            { slug: "beta", title: "Segunda spec" },
        ],
        startedAt: null,
        createdAt: "2026-12-01T10:00:00.000Z",
        ...overrides,
    }) as CycleDTO;

const searchable = (text: string, recency: string): BoardSearchItem => ({
    kind: "card",
    value: `card:${text}`,
    title: text,
    subtitle: null,
    subtitleColor: null,
    meta: null,
    searchText: normalizeSearchText(text),
    recency,
    href: "/",
});

describe("cardColumnLabel", () => {
    const { columns, notReady } = boardsDictionary.board;

    it.each([
        [{ lane: "drafts", ready: false, stageKey: "spec" }, columns.drafts],
        [{ lane: "tasks", ready: true, stageKey: null }, columns.tasks],
        [{ lane: "tasks", ready: false, stageKey: null }, notReady.title],
        [{ lane: "stage", ready: false, stageKey: "analyze" }, "Analisando"],
        [
            { lane: "stage", ready: false, stageKey: "gone" },
            columns.removedStage,
        ],
        [{ lane: "done", ready: false, stageKey: null }, columns.done],
    ] as const)("labels %j", (cardState, expected) => {
        expect(cardColumnLabel(cardState, config, boardsDictionary)).toBe(
            expected
        );
    });

    it("leaves a stage card without a label when the board config is missing", () => {
        expect(
            cardColumnLabel(
                { lane: "stage", ready: false, stageKey: "analyze" },
                null,
                boardsDictionary
            )
        ).toBeNull();
    });
});

describe("discoveryStatusText", () => {
    const copy = boardsDictionary.discoveries;
    const counts = (pending: number) => ({
        proposals: 3,
        pending,
        accepted: 0,
        discarded: 0,
    });

    it("covers running, pending, failed and done", () => {
        expect(
            discoveryStatusText({ status: "running", counts: counts(0) }, copy)
        ).toBe(copy.status.running);
        expect(
            discoveryStatusText({ status: "done", counts: counts(2) }, copy)
        ).toBe("2 para decidir");
        expect(
            discoveryStatusText({ status: "failed", counts: counts(0) }, copy)
        ).toBe(copy.status.failed);
        expect(
            discoveryStatusText({ status: "done", counts: counts(0) }, copy)
        ).toBe(copy.status.done);
    });
});

describe("search items", () => {
    it("builds the card item with column and href", () => {
        const [item] = cardSearchItems([card()], context);

        expect(item).toMatchObject({
            kind: "card",
            value: "card:busca",
            title: "Busca no board",
            subtitle: boardsDictionary.board.columns.tasks,
            subtitleColor: "teal",
            href: "/card/busca",
        });
    });

    it("builds the discovery item with focus, context, date and status", () => {
        const [item] = discoverySearchItems([discovery()], context);

        expect(item.title).toBe("Foco em produto");
        expect(item.subtitle).toBe("Melhorar a confiança");
        expect(item.meta).toBe("em 2026-12-01T10:00:00.000Z · Concluída");
        expect(
            discoverySearchItems([discovery({ context: "  " })], context)[0]
                .subtitle
        ).toBeNull();
    });

    it("builds the cycle item with titles, count, start date and status", () => {
        const [item] = cycleSearchItems([cycle()], context);

        expect(item.title).toBe("Primeira spec, Segunda spec");
        expect(item.subtitle).toBe("2 tarefas");
        expect(item.meta).toBe("em 2026-12-01T10:00:00.000Z · Rodando");
        expect(
            cycleSearchItems(
                [
                    cycle({
                        items: [cycle().items[0]],
                        startedAt: "2026-12-02T00:00:00.000Z",
                    }),
                ],
                context
            )[0]
        ).toMatchObject({
            subtitle: "1 tarefa",
            meta: "em 2026-12-02T00:00:00.000Z · Rodando",
        });
    });
});

describe("cycleSearchItems with a removed item", () => {
    it("leaves it out of the title, the count and the search", () => {
        const [first, second] = cycle().items;
        const [item] = cycleSearchItems(
            [cycle({ items: [first, { ...second, status: "removed" }] })],
            context
        );

        expect(item.title).toBe("Primeira spec");
        expect(item.subtitle).toBe("1 tarefa");
        expect(filterSearchItems([item], "segunda")).toHaveLength(0);
    });
});

describe("filterSearchItems", () => {
    const items = cardSearchItems(
        [
            card({
                slug: "a",
                title: "Configuração do board",
                updatedAt: "2026-12-01",
            }),
            card({ slug: "b", title: "Busca rápida", updatedAt: "2026-12-03" }),
            card({
                slug: "c",
                title: "Busca e configuração",
                updatedAt: "2026-12-02",
            }),
        ],
        context
    );

    it("ignores accents and case", () => {
        expect(
            filterSearchItems(items, "CONFIGURACAO").map((i) => i.value)
        ).toEqual(["card:c", "card:a"]);
    });

    it("requires every word, in any order", () => {
        expect(
            filterSearchItems(items, "configuracao busca").map((i) => i.value)
        ).toEqual(["card:c"]);
    });

    it("matches the slug and treats blank text as empty", () => {
        expect(filterSearchItems(items, "  b  ")[0].value).toBe("card:b");
        expect(filterSearchItems(items, "   ")).toHaveLength(items.length);
    });

    it("matches discovery by focus label and context, cycle by spec title", () => {
        const discoveryItems = discoverySearchItems([discovery()], context);
        expect(filterSearchItems(discoveryItems, "produto")).toHaveLength(1);
        expect(filterSearchItems(discoveryItems, "confianca")).toHaveLength(1);
        const cycleItems = cycleSearchItems([cycle()], context);
        expect(filterSearchItems(cycleItems, "segunda")).toHaveLength(1);
        expect(filterSearchItems(cycleItems, "beta")).toHaveLength(1);
        expect(filterSearchItems(cycleItems, "terceira")).toHaveLength(0);
    });

    it("limits to 5 without text and 8 with text, newest first", () => {
        const many = Array.from({ length: TOTAL_ITEMS }, (_, index) =>
            searchable(
                `item ${index}`,
                `2026-12-${String(index + 1).padStart(PAD_WIDTH, "0")}`
            )
        );

        const recent = filterSearchItems(many, "");
        expect(recent).toHaveLength(SEARCH_LIMIT_EMPTY);
        expect(recent[0].title).toBe("item 11");
        expect(filterSearchItems(many, "item")).toHaveLength(
            SEARCH_LIMIT_QUERY
        );
    });
});
