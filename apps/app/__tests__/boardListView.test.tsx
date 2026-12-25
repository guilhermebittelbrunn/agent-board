import { globalTranslations } from "@repo/internationalization/translations/global";
import { parseBoardConfig } from "@repo/kanban-contract";
import type { CardDTO } from "@repo/sdk/src/types";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BoardListView } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardListView";
import type { CardCycleLink } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/cardCycleMark";
import { groupCardsByColumn } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/groupCardsByColumn";

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useBoardDispatchPause",
    () => ({ useBoardDispatchPause: () => null })
);

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;

const config = parseBoardConfig({
    version: 1,
    name: "sample",
    flow: { order: "free" },
    stages: [
        { key: "analyze", column: "Análise", command: "/analyze" },
        { key: "develop", column: "Executando", command: "/develop" },
    ],
}).data;
if (!config) {
    throw new Error("invalid config");
}

const card = (slug: string, overrides: Partial<CardDTO> = {}): CardDTO => ({
    id: `b__${slug}`,
    boardId: "b",
    slug,
    title: `Título ${slug}`,
    spec: {
        path: `specs/${slug}.md`,
        sha: "x",
        status: "approved",
        ref: null,
        dependsOn: [],
        contendsOn: [],
    },
    ready: true,
    orphan: false,
    lane: "tasks",
    origin: "repository",
    request: null,
    specApproval: null,
    blockers: [],
    stageKey: null,
    state: "idle",
    pendingAsk: null,
    activeRunId: null,
    lastRun: null,
    pullRequest: null,
    pullRequestError: null,
    pullRequestSyncedAt: null,
    doneBySync: false,
    discard: null,
    cycleId: null,
    reworkLoops: 0,
    retries: 0,
    order: 0,
    branch: null,
    movedAt: null,
    syncedAt: "2026-11-26T10:00:00.000Z",
    createdAt: "2026-11-26T10:00:00.000Z",
    updatedAt: "2026-11-26T10:00:00.000Z",
    deletedAt: null,
    ...overrides,
});

const CARDS = [
    card("search", { order: 0 }),
    card("shortcuts", { order: 1 }),
    card("dark", { order: 2 }),
    card("running", {
        lane: "stage",
        stageKey: "analyze",
        branch: "feat/running",
    }),
    card("shipped", {
        lane: "done",
        ready: false,
        doneBySync: true,
        spec: {
            path: "specs/shipped.md",
            sha: "x",
            status: "done",
            ref: null,
            dependsOn: [],
            contendsOn: [],
        },
    }),
];

const notReady = {
    backlog: { approvableStatus: "proposed", doneStatus: "done" },
    canApprove: true,
    approvingSlug: null,
    onApprove: vi.fn(),
};

const draw = (
    canPrioritize = true,
    canTrigger = true,
    cards = CARDS,
    cycleLinkOf?: (target: CardDTO) => CardCycleLink | null
) => {
    const onMove = vi.fn();
    const onReorder = vi.fn();
    render(
        <BoardListView
            boardsDictionary={boardsDictionary}
            canPrioritize={canPrioritize}
            canTrigger={canTrigger}
            cardHref={(slug) => `/boards/b/cards/${slug}`}
            columnColors={{}}
            columns={groupCardsByColumn(cards, config).columns}
            config={config}
            cycleLinkOf={cycleLinkOf}
            notReady={notReady}
            onMove={onMove}
            onReorder={onReorder}
        />
    );
    return { onMove, onReorder };
};

const CYCLE_BADGE = /^Ciclo/;
const LEADING_TEXT = /^[^\d]+/;
const TASKS_TITLE = /^Tarefas/;
const NOT_READY_TITLE = /^Não prontas/;
const WAITING_GROUP = /Aguardando/;
const SECTIONS_BEFORE_TASKS = 3;
const NEGATIVE_NOTE = /^Nota negative$/;
const DONE_TITLE = /^Concluído/;
const CARD_MENU_TRIGGER = /^Ações de/;
const TOTAL_BEFORE_FILTER = 10;

afterEach(cleanup);

const openMenuOf = async (title: string) => {
    // Radix opens the menu on a left-button pointerdown, not on click.
    fireEvent.pointerDown(
        screen.getByRole("button", { name: `Ações de ${title}` }),
        { button: 0, ctrlKey: false }
    );
    return await screen.findByRole("menu");
};

describe("BoardListView", () => {
    it("links a row to the cycle that queues or runs it", () => {
        draw(true, true, CARDS, (target) =>
            target.slug === "search"
                ? { href: "/boards/b/cycles/c1", pending: true, paused: false }
                : null
        );

        const badge = screen.getByRole("link", { name: "Ciclo · na fila" });
        expect(badge.getAttribute("href")).toBe("/boards/b/cycles/c1");
        expect(screen.getAllByRole("link", { name: CYCLE_BADGE })).toHaveLength(
            1
        );
    });

    it("draws a robot on a card a runner is running", () => {
        draw(true, true, [
            ...CARDS,
            card("busy", {
                lane: "stage",
                stageKey: "analyze",
                state: "running",
                activeRunId: "r1",
            }),
        ]);

        const running = screen
            .getByRole("link", { name: "Título busy" })
            .closest("li");
        expect(
            running?.querySelector("[data-turn-actor='agent']")
        ).not.toBeNull();
    });

    it("draws the last action of a running card under its row", () => {
        draw(true, true, [
            card("busy", {
                lane: "stage",
                stageKey: "analyze",
                state: "running",
                activeRunId: "r1",
                liveActivity: {
                    cardId: "b__busy",
                    runId: "r1",
                    name: "Read",
                    detail: "apps/api/route.ts",
                    subagent: false,
                    at: new Date().toISOString(),
                },
            }),
        ]);

        const row = screen
            .getByRole("link", { name: "Título busy" })
            .closest("li");
        expect(row?.textContent).toContain("Última ação:");
        expect(row?.textContent).toContain("Read apps/api/route.ts");
        expect(row?.querySelector("time")?.textContent).toBe("agora");
    });

    it("draws one section per column, in the order of the board", () => {
        draw();

        expect(
            screen
                .getAllByRole("heading", { level: 2 })
                .map((heading) => heading.textContent?.match(LEADING_TEXT)?.[0])
        ).toEqual([
            "Rascunhos",
            "Tarefas",
            "Análise",
            "Executando",
            "Concluído",
            "Descartados",
        ]);
    });

    it("starts every section open except Done, whose title still shows the count", () => {
        draw();

        expect(
            screen
                .getByRole("button", { name: TASKS_TITLE })
                .getAttribute("aria-expanded")
        ).toBe("true");
        const done = screen.getByRole("button", { name: DONE_TITLE });
        expect(done.getAttribute("aria-expanded")).toBe("false");
        expect(done.textContent).toContain("1");
        expect(screen.queryByText("Título shipped")).toBeNull();

        fireEvent.click(done);
        expect(screen.getByText("Título shipped")).toBeTruthy();
        expect(screen.getByText("Entregue no repositório")).toBeTruthy();
    });

    it("shows the translated spec status of each row", () => {
        draw();

        expect(screen.getAllByText("Aprovada").length).toBeGreaterThan(0);
    });

    it("offers the move menu to who can prioritize and reorders the queue", async () => {
        const { onReorder, onMove } = draw();
        const menu = await openMenuOf("Título dark");

        expect(
            within(menu)
                .getAllByRole("menuitem")
                .map((item) => item.textContent)
        ).toEqual([
            "Mover para o topo",
            "Subir",
            "Mover para Análise",
            "Mover para Executando",
            "Mover para Concluído",
        ]);

        fireEvent.click(within(menu).getByText("Mover para o topo"));
        expect(onReorder.mock.calls[0]?.[0].slug).toBe("dark");
        expect(onReorder.mock.calls[0]?.slice(1)).toEqual([
            ["dark", "search", "shortcuts"],
            0,
        ]);
        expect(onMove).not.toHaveBeenCalled();
    });

    it("moves a card to a stage from the menu", async () => {
        const { onMove } = draw();
        const menu = await openMenuOf("Título search");

        fireEvent.click(within(menu).getByText("Mover para Executando"));

        expect(onMove.mock.calls[0]?.[0].slug).toBe("search");
        expect(onMove.mock.calls[0]?.[1].target).toEqual({
            lane: "stage",
            stageKey: "develop",
        });
    });

    it("hides the menu for a role that cannot prioritize and for a card with a live run", () => {
        draw(false);
        expect(
            screen.queryByRole("button", { name: CARD_MENU_TRIGGER })
        ).toBeNull();
        cleanup();

        draw(true, true, [card("busy", { activeRunId: "run-1", order: 0 })]);
        expect(
            screen.queryByRole("button", { name: CARD_MENU_TRIGGER })
        ).toBeNull();
    });

    it("shows no picture on a card that has a cover", () => {
        draw(true, true, [
            card("pictured", {
                order: 0,
                coverImage: {
                    eventId: "e1",
                    label: "Lista, tema claro",
                    url: "https://storage.example/cover.png",
                },
            }),
        ]);

        expect(screen.queryByRole("img")).toBeNull();
    });
});

describe("BoardListView stage result", () => {
    const result = (tone: "positive" | "negative", at: string) => [
        { stageKey: "analyze", label: `Nota ${tone}`, tone, at },
    ];
    const WITH_RESULTS = [
        card("queued", {
            order: 0,
            stageResults: result("negative", "2026-11-26T10:00:00.000Z"),
        }),
        card("bad", {
            lane: "done",
            ready: false,
            stageResults: result("negative", "2026-11-26T10:00:00.000Z"),
        }),
        card("plain", { lane: "done", ready: false }),
        card("good", {
            lane: "done",
            ready: false,
            stageResults: result("positive", "2026-11-26T10:00:00.000Z"),
        }),
    ];
    const SORT_GROUP = "Ordem da lista";

    const rowsOf = (sectionTitle: RegExp) =>
        within(
            screen
                .getByRole("heading", { name: sectionTitle })
                .closest("section") as HTMLElement
        )
            .getAllByRole("link")
            .map((link) => link.textContent);

    it("shows the badge on the row that has a result", () => {
        draw(true, true, WITH_RESULTS);
        fireEvent.click(screen.getByRole("button", { name: DONE_TITLE }));

        expect(screen.getAllByText("Nota positive")).toHaveLength(1);
        expect(screen.getAllByText(NEGATIVE_NOTE)).toHaveLength(2);
    });

    it("offers the order switch only when a card has a result", () => {
        draw();
        expect(
            screen.queryByRole("radiogroup", { name: SORT_GROUP })
        ).toBeNull();

        cleanup();
        draw(true, true, WITH_RESULTS);
        expect(
            screen.getByRole("radiogroup", { name: SORT_GROUP })
        ).toBeTruthy();
    });

    it("reserves no result column on a board without results", () => {
        const { container } = render(
            <BoardListView
                boardsDictionary={boardsDictionary}
                canPrioritize
                canTrigger
                cardHref={(slug) => `/boards/b/cards/${slug}`}
                columnColors={{}}
                columns={groupCardsByColumn(CARDS, config).columns}
                config={config}
                notReady={notReady}
                onMove={vi.fn()}
                onReorder={vi.fn()}
            />
        );

        expect(container.querySelector(".md\\:w-44")).toBeNull();
    });

    it("keeps one fixed-width result slot per row once a card has a result", () => {
        draw(true, true, WITH_RESULTS);
        fireEvent.click(screen.getByRole("button", { name: DONE_TITLE }));

        const slots = document.querySelectorAll(".md\\:w-44");
        const rows = document.querySelectorAll("a[href*='/cards/']").length;
        expect(slots.length).toBe(rows);
    });

    it("sorts Done by result, and keeps the Tasks queue where it is", () => {
        draw(true, true, [
            card("first", { order: 0 }),
            card("second", {
                order: 1,
                stageResults: result("positive", "2026-11-26T10:00:00.000Z"),
            }),
            ...WITH_RESULTS.slice(1),
        ]);
        fireEvent.click(screen.getByRole("button", { name: DONE_TITLE }));
        const boardOrder = rowsOf(DONE_TITLE);

        fireEvent.click(screen.getByRole("radio", { name: "Resultado" }));

        expect(rowsOf(DONE_TITLE)).toEqual([
            "Título good",
            "Título bad",
            "Título plain",
        ]);
        expect(rowsOf(TASKS_TITLE)).toEqual(["Título first", "Título second"]);

        fireEvent.click(screen.getByRole("radio", { name: "Ordem do quadro" }));
        expect(rowsOf(DONE_TITLE)).toEqual(boardOrder);
    });
});

describe("BoardListView not-ready section", () => {
    const pending = card("pending", {
        ready: false,
        title: "Spec pendente",
        spec: {
            path: "specs/pending.md",
            sha: "x",
            status: "proposed",
            ref: null,
            dependsOn: [],
            contendsOn: [],
        },
    });

    it("sits between Drafts and Tasks, open, with the group titles and no row menu", () => {
        draw(true, true, [pending]);

        const trigger = screen.getByRole("button", { name: NOT_READY_TITLE });
        expect(trigger.getAttribute("aria-expanded")).toBe("true");
        expect(
            screen
                .getAllByRole("heading", { level: 2 })
                .map((heading) => heading.textContent?.match(LEADING_TEXT)?.[0])
                .slice(0, SECTIONS_BEFORE_TASKS)
        ).toEqual(["Rascunhos", "Não prontas", "Tarefas"]);
        expect(
            screen.getByRole("heading", { level: 3, name: WAITING_GROUP })
        ).toBeTruthy();
        expect(
            screen.queryByRole("button", { name: CARD_MENU_TRIGGER })
        ).toBeNull();
    });

    it("is absent when every card is ready", () => {
        draw();

        expect(
            screen.queryByRole("button", { name: NOT_READY_TITLE })
        ).toBeNull();
    });

    it("approves a spec from its row", () => {
        draw(true, true, [pending]);

        fireEvent.click(
            screen.getByRole("button", { name: "Aprovar Spec pendente" })
        );

        expect(notReady.onApprove).toHaveBeenCalledWith(pending);
    });
});

const drawFiltered = (cards: CardDTO[], total: number) => {
    render(
        <BoardListView
            boardsDictionary={boardsDictionary}
            canPrioritize
            canTrigger
            cardHref={(slug) => `/boards/b/cards/${slug}`}
            columnColors={{}}
            columns={groupCardsByColumn(cards, config).columns.map((item) => ({
                ...item,
                total,
            }))}
            config={config}
            filterActive
            notReady={notReady}
            onMove={vi.fn()}
            onReorder={vi.fn()}
        />
    );
};

describe("BoardListView with a filter on", () => {
    it("counts each section against its total", () => {
        drawFiltered(CARDS, TOTAL_BEFORE_FILTER);

        const tasks = screen.getByRole("heading", { name: TASKS_TITLE });
        expect(tasks.textContent).toContain("3 de 10");
        expect(within(tasks).getByText("3 de 10 cards")).toBeTruthy();
    });

    it("says no card matches in an empty section", () => {
        drawFiltered([], TOTAL_BEFORE_FILTER);

        expect(
            screen.getAllByText("Nenhum card neste filtro.").length
        ).toBeGreaterThan(0);
    });

    it("hides the queue entries of a Tasks row", async () => {
        drawFiltered(CARDS, TOTAL_BEFORE_FILTER);
        const menu = await openMenuOf("Título dark");

        expect(within(menu).queryByText("Subir")).toBeNull();
        expect(within(menu).queryByText("Mover para o topo")).toBeNull();
    });
});

describe("BoardListView pull request review", () => {
    it("shows what the reviews add up to on the row", () => {
        draw(true, true, [
            card("reviewed", {
                lane: "stage",
                stageKey: "analyze",
                pullRequest: {
                    number: 12,
                    state: "open",
                    reviewsSummary: "changes_requested",
                    mergeability: "clean",
                    checks: [],
                    previews: [],
                } as unknown as CardDTO["pullRequest"],
            }),
        ]);

        const { review } = boardsDictionary.board.card.pullRequest;
        expect(
            screen.getByTitle(`${review.prefix} ${review.changes_requested}`)
        ).toBeTruthy();
    });
});

describe("BoardListView reverted delivery", () => {
    it("marks only the card whose revert was merged", () => {
        const delivered = (slug: string, state: "open" | "merged") =>
            card(slug, {
                lane: "done",
                pullRequest: { number: 12, state: "merged" } as never,
                deliveryRevert: {
                    deliveryNumber: 12,
                    requestedAt: "2026-12-24T12:00:00.000Z",
                    pullRequest: { state },
                    error: null,
                } as never,
            });

        draw(true, true, [
            delivered("undone", "merged"),
            delivered("pending", "open"),
        ]);
        fireEvent.click(screen.getByRole("button", { name: DONE_TITLE }));

        expect(screen.getByText("Título pending")).toBeTruthy();
        expect(
            screen.getAllByText(boardsDictionary.board.card.reverted)
        ).toHaveLength(1);
    });
});
