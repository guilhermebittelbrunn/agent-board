import { globalTranslations } from "@repo/internationalization/translations/global";
import { parseBoardConfig } from "@repo/kanban-contract";
import type { CardDTO } from "@repo/sdk/src/types";
import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BoardColumns } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardColumns";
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
];

const notReady = {
    backlog: { approvableStatus: "proposed", doneStatus: "done" },
    canApprove: true,
    approvingSlug: null,
    onApprove: vi.fn(),
};

const PENDING = card("pending", {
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

const DELIVERED_TITLE = /Entregues/;

const sequentialConfig = { ...config, flow: { order: "sequential" as const } };

const draw = (
    canPrioritize = true,
    canTrigger = true,
    cards = CARDS,
    boardConfig = config
) => {
    const onMove = vi.fn();
    const onReorder = vi.fn();
    render(
        <BoardColumns
            boardsDictionary={boardsDictionary}
            canPrioritize={canPrioritize}
            canTrigger={canTrigger}
            cardHref={(slug) => `/boards/b/cards/${slug}`}
            columnColors={{}}
            columns={groupCardsByColumn(cards, boardConfig).columns}
            config={boardConfig}
            notReady={notReady}
            onMove={onMove}
            onReorder={onReorder}
        />
    );
    return { onMove, onReorder };
};

const draggableOf = (title: string) => {
    const element = screen
        .getByRole("link", { name: title })
        .closest("[draggable]");
    if (!element) {
        throw new Error(`no draggable card for ${title}`);
    }
    return element;
};

const ANALYSIS_COLUMN = /^Análise/;
const DEVELOP_COLUMN = /^Executando/;
const NOT_READY_COLUMN = /^Não prontas/;
const TASKS_COLUMN = /^Tarefas/;
const TRAILING_COUNT = /\d.*$/;
const COLUMNS_BEFORE_TASKS = 3;
const CARD_MENU_TRIGGER = /^Ações de/;

const columnNamed = (name: RegExp) => screen.getByRole("region", { name });

const dataTransfer = () => ({
    setData: vi.fn(),
    getData: vi.fn(),
    effectAllowed: "",
    dropEffect: "",
});

const openMenuOf = async (title: string) => {
    // Radix opens the menu on a left-button pointerdown, not on click.
    fireEvent.pointerDown(
        screen.getByRole("button", { name: `Ações de ${title}` }),
        { button: 0, ctrlKey: false }
    );
    return await screen.findByRole("menu");
};

afterEach(cleanup);

describe("BoardColumns and the stage order", () => {
    it("blocks the column that skips a stage and says which stage to finish", () => {
        const { onMove } = draw(true, true, CARDS, sequentialConfig);
        const transfer = dataTransfer();
        const develop = columnNamed(DEVELOP_COLUMN);

        fireEvent.dragStart(draggableOf("Título shortcuts"), {
            dataTransfer: transfer,
        });

        expect(develop.hasAttribute("data-drop-blocked")).toBe(true);
        expect(within(develop).getByText("Termine Análise antes")).toBeTruthy();
        expect(
            columnNamed(ANALYSIS_COLUMN).hasAttribute("data-drop-blocked")
        ).toBe(false);

        fireEvent.dragOver(develop, { dataTransfer: transfer });
        fireEvent.drop(develop, { dataTransfer: transfer });

        expect(onMove).not.toHaveBeenCalled();
        expect(develop.hasAttribute("data-drop-target")).toBe(false);
    });

    it("clears the blocked column when the drag ends", () => {
        draw(true, true, CARDS, sequentialConfig);
        const transfer = dataTransfer();
        const dragged = draggableOf("Título shortcuts");

        fireEvent.dragStart(dragged, { dataTransfer: transfer });
        fireEvent.dragEnd(dragged, { dataTransfer: transfer });

        expect(
            columnNamed(DEVELOP_COLUMN).hasAttribute("data-drop-blocked")
        ).toBe(false);
    });

    it("offers the next stage to a card whose run succeeded", async () => {
        const succeeded = card("done-analysis", {
            lane: "stage",
            stageKey: "analyze",
            lastRun: {
                id: "r1",
                stageKey: "analyze",
                status: "finished",
                outcome: "success",
                endReason: null,
                stoppedByLogin: null,
                finishedAt: "2026-11-26T10:00:00.000Z",
            },
        });
        draw(true, true, [succeeded], sequentialConfig);
        const menu = await openMenuOf("Título done-analysis");
        const labels = within(menu)
            .getAllByRole("menuitem")
            .map((item) => item.textContent);

        expect(labels).toContain("Mover para Executando");
    });

    it("lists only the destinations the order allows in the move menu", async () => {
        draw(true, true, CARDS, sequentialConfig);
        const menu = await openMenuOf("Título search");
        const labels = within(menu)
            .getAllByRole("menuitem")
            .map((item) => item.textContent);

        expect(labels).toEqual([
            "Descer",
            "Mover para Análise",
            "Mover para Concluído",
        ]);
    });
});

describe("BoardColumns dragging", () => {
    it("reorders Tasks when a card is dropped on another card of the queue", () => {
        const { onReorder, onMove } = draw();
        const transfer = dataTransfer();

        fireEvent.dragStart(draggableOf("Título dark"), {
            dataTransfer: transfer,
        });
        fireEvent.dragOver(draggableOf("Título search"), {
            dataTransfer: transfer,
        });
        fireEvent.drop(draggableOf("Título search"), {
            dataTransfer: transfer,
        });

        expect(transfer.setData).toHaveBeenCalledWith("text/plain", "dark");
        expect(onReorder).toHaveBeenCalledTimes(1);
        expect(onReorder.mock.calls[0]?.[0].slug).toBe("dark");
        expect(onReorder.mock.calls[0]?.slice(1)).toEqual([
            ["dark", "search", "shortcuts"],
            0,
        ]);
        expect(onMove).not.toHaveBeenCalled();
    });

    it("asks to trigger the stage a Tasks card is dropped on", () => {
        const { onMove, onReorder } = draw();
        const transfer = dataTransfer();
        const analysis = columnNamed(ANALYSIS_COLUMN);

        fireEvent.dragStart(draggableOf("Título shortcuts"), {
            dataTransfer: transfer,
        });
        fireEvent.dragOver(analysis, { dataTransfer: transfer });

        expect(analysis.hasAttribute("data-drop-target")).toBe(true);

        fireEvent.drop(analysis, { dataTransfer: transfer });

        expect(onMove).toHaveBeenCalledTimes(1);
        expect(onMove.mock.calls[0]?.[0].slug).toBe("shortcuts");
        expect(onMove.mock.calls[0]?.[1].target).toEqual({
            lane: "stage",
            stageKey: "analyze",
        });
        expect(onReorder).not.toHaveBeenCalled();
        expect(analysis.hasAttribute("data-drop-target")).toBe(false);
    });

    it("ignores a drop on the column the card is already in", () => {
        const { onMove } = draw();
        const transfer = dataTransfer();
        const analysis = columnNamed(ANALYSIS_COLUMN);

        fireEvent.dragStart(draggableOf("Título running"), {
            dataTransfer: transfer,
        });
        fireEvent.dragOver(analysis, { dataTransfer: transfer });

        expect(analysis.hasAttribute("data-drop-target")).toBe(false);

        fireEvent.drop(analysis, { dataTransfer: transfer });

        expect(onMove).not.toHaveBeenCalled();
    });

    it("sends a stage card dropped on a Tasks card back to Tasks", () => {
        const { onMove, onReorder } = draw();
        const transfer = dataTransfer();

        fireEvent.dragStart(draggableOf("Título running"), {
            dataTransfer: transfer,
        });
        fireEvent.drop(draggableOf("Título search"), {
            dataTransfer: transfer,
        });

        expect(onReorder).not.toHaveBeenCalled();
        expect(onMove.mock.calls[0]?.[1].target).toEqual({ lane: "tasks" });
    });

    it("refuses drops on stage columns when no stage can be triggered", () => {
        const { onMove } = draw(true, false);
        const transfer = dataTransfer();
        const analysis = columnNamed(ANALYSIS_COLUMN);

        fireEvent.dragStart(draggableOf("Título shortcuts"), {
            dataTransfer: transfer,
        });
        fireEvent.dragOver(analysis, { dataTransfer: transfer });
        fireEvent.drop(analysis, { dataTransfer: transfer });

        expect(analysis.hasAttribute("data-drop-target")).toBe(false);
        expect(onMove).not.toHaveBeenCalled();
    });

    it("keeps a card with a live run in place: not draggable and without the menu", () => {
        draw(true, true, [
            ...CARDS,
            card("live", {
                lane: "stage",
                stageKey: "develop",
                state: "running",
                activeRunId: "r1",
            }),
        ]);

        expect(draggableOf("Título live").getAttribute("draggable")).toBe(
            "false"
        );
        expect(
            screen.queryByRole("button", { name: "Ações de Título live" })
        ).toBeNull();
        expect(
            screen.getByRole("button", { name: "Ações de Título running" })
        ).toBeTruthy();
    });

    it("leaves cards undraggable and without the menu for a role that cannot prioritize", () => {
        draw(false);

        expect(draggableOf("Título search").getAttribute("draggable")).toBe(
            "false"
        );
        expect(
            screen.queryByRole("button", { name: CARD_MENU_TRIGGER })
        ).toBeNull();
    });
});

describe("CardMoveMenu", () => {
    it("offers only the moves that change the first card of Tasks", async () => {
        draw();
        const menu = await openMenuOf("Título search");
        const labels = within(menu)
            .getAllByRole("menuitem")
            .map((item) => item.textContent);

        expect(labels).toEqual([
            "Descer",
            "Mover para Análise",
            "Mover para Executando",
            "Mover para Concluído",
        ]);
    });

    it("leaves the stage columns out of the menu when no stage can be triggered", async () => {
        draw(true, false);
        const menu = await openMenuOf("Título search");
        const labels = within(menu)
            .getAllByRole("menuitem")
            .map((item) => item.textContent);

        expect(labels).toEqual(["Descer", "Mover para Concluído"]);
    });

    it("reorders and moves from the menu", async () => {
        const { onMove, onReorder } = draw();
        let menu = await openMenuOf("Título dark");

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
        expect(onReorder.mock.calls[0]?.slice(1)).toEqual([
            ["dark", "search", "shortcuts"],
            0,
        ]);

        cleanup();
        const second = draw();
        menu = await openMenuOf("Título running");
        const labels = within(menu)
            .getAllByRole("menuitem")
            .map((item) => item.textContent);

        expect(labels).toEqual([
            "Mover para Tarefas",
            "Mover para Executando",
            "Mover para Concluído",
        ]);

        fireEvent.click(within(menu).getByText("Mover para Executando"));
        expect(second.onMove.mock.calls[0]?.[1].target).toEqual({
            lane: "stage",
            stageKey: "develop",
        });
        expect(onMove).not.toHaveBeenCalled();
    });

    it("puts the keyboard focus back on the card's menu after it moves", async () => {
        const columnsOf = (cards: CardDTO[]) =>
            groupCardsByColumn(cards, config).columns;
        const props = {
            columnColors: {},
            config,
            boardsDictionary,
            canPrioritize: true,
            canTrigger: true,
            cardHref: (slug: string) => `/boards/b/cards/${slug}`,
            notReady,
            onMove: vi.fn(),
            onReorder: vi.fn(),
        };
        const { rerender } = render(
            <BoardColumns {...props} columns={columnsOf(CARDS)} />
        );

        const menu = await openMenuOf("Título shortcuts");
        fireEvent.click(within(menu).getByText("Mover para Análise"));
        const moved = CARDS.map((item) =>
            item.slug === "shortcuts"
                ? {
                      ...item,
                      lane: "stage" as const,
                      stageKey: "analyze",
                      movedAt: "2026-11-26T11:00:00.000Z",
                  }
                : item
        );
        rerender(<BoardColumns {...props} columns={columnsOf(moved)} />);

        const trigger = within(columnNamed(ANALYSIS_COLUMN)).getByRole(
            "button",
            { name: "Ações de Título shortcuts" }
        );
        await waitFor(() => expect(document.activeElement).toBe(trigger));
    });
});

describe("BoardColumns moved card entrance", () => {
    const ENTRANCE = "motion-safe:animate-in";
    const cardClassOf = (title: string) =>
        screen.getByRole("link", { name: title }).closest('[data-slot="card"]')
            ?.className ?? "";
    const columnsOf = (cards: CardDTO[]) =>
        groupCardsByColumn(cards, config).columns;
    const props = {
        boardsDictionary,
        columnColors: {},
        config,
        canPrioritize: true,
        canTrigger: true,
        cardHref: (slug: string) => `/boards/b/cards/${slug}`,
        notReady,
        onMove: vi.fn(),
        onReorder: vi.fn(),
    };
    const runningBackInTasks = CARDS.map((item) =>
        item.slug === "running"
            ? { ...item, lane: "tasks" as const, stageKey: null, order: 3 }
            : item
    );

    it("plays only on the card dropped in another column on this screen", () => {
        const { rerender } = render(
            <BoardColumns {...props} columns={columnsOf(CARDS)} />
        );
        const transfer = dataTransfer();
        fireEvent.dragStart(draggableOf("Título running"), {
            dataTransfer: transfer,
        });
        fireEvent.drop(draggableOf("Título search"), {
            dataTransfer: transfer,
        });
        expect(cardClassOf("Título running")).not.toContain(ENTRANCE);

        rerender(
            <BoardColumns {...props} columns={columnsOf(runningBackInTasks)} />
        );

        expect(cardClassOf("Título running")).toContain(ENTRANCE);
        expect(cardClassOf("Título search")).not.toContain(ENTRANCE);
    });

    it("stays still when the poll moves a card", () => {
        const { rerender } = render(
            <BoardColumns {...props} columns={columnsOf(CARDS)} />
        );

        rerender(
            <BoardColumns {...props} columns={columnsOf(runningBackInTasks)} />
        );

        expect(cardClassOf("Título running")).not.toContain(ENTRANCE);
    });
});

describe("BoardColumns not-ready column", () => {
    const withPending = [...CARDS, PENDING];

    it("sits between Drafts and Tasks and is absent without a card", () => {
        draw(true, true, withPending);

        expect(
            screen
                .getAllByRole("heading", { level: 2 })
                .slice(0, COLUMNS_BEFORE_TASKS)
                .map((heading) =>
                    heading.textContent?.replace(TRAILING_COUNT, "")
                )
        ).toEqual(["Rascunhos", "Não prontas", "Tarefas"]);

        cleanup();
        draw();

        expect(
            screen.queryByRole("heading", { name: NOT_READY_COLUMN })
        ).toBeNull();
    });

    it("keeps its cards out of dragging and out of the menu", () => {
        draw(true, true, withPending);
        const column = columnNamed(NOT_READY_COLUMN);

        expect(column.querySelector("[draggable=true]")).toBeNull();
        expect(
            within(column).queryByRole("button", { name: CARD_MENU_TRIGGER })
        ).toBeNull();
    });

    it("refuses a dragged card and moves nothing when it is dropped", () => {
        const { onMove, onReorder } = draw(true, true, withPending);
        const transfer = dataTransfer();
        const column = columnNamed(NOT_READY_COLUMN);

        fireEvent.dragStart(draggableOf("Título search"), {
            dataTransfer: transfer,
        });
        fireEvent.dragOver(column, { dataTransfer: transfer });
        expect(column.className).not.toContain("ring-primary");
        fireEvent.drop(column, { dataTransfer: transfer });

        expect(onMove).not.toHaveBeenCalled();
        expect(onReorder).not.toHaveBeenCalled();
    });

    it("never offers the column as a destination", async () => {
        draw(true, true, withPending);

        fireEvent.pointerDown(
            screen.getByRole("button", { name: "Ações de Título search" }),
            { button: 0, ctrlKey: false }
        );
        const menu = await screen.findByRole("menu");

        expect(within(menu).queryByText("Mover para Não prontas")).toBeNull();
    });

    it("keeps the delivered group closed inside the column", () => {
        draw(true, true, [
            ...withPending,
            card("shipped", {
                ready: false,
                title: "Spec entregue",
                spec: {
                    path: "specs/shipped.md",
                    sha: "x",
                    status: "done",
                    ref: null,
                    dependsOn: [],
                    contendsOn: [],
                },
            }),
        ]);

        const trigger = screen.getByRole("button", { name: DELIVERED_TITLE });
        expect(trigger.getAttribute("aria-expanded")).toBe("false");
        expect(
            screen.queryByRole("link", { name: "Spec entregue" })
        ).toBeNull();
    });

    it("approves a spec from its row", () => {
        draw(true, true, withPending);

        fireEvent.click(
            screen.getByRole("button", { name: "Aprovar Spec pendente" })
        );

        expect(notReady.onApprove).toHaveBeenCalledWith(PENDING);
    });
});

const drawFiltered = () => {
    const onReorder = vi.fn();
    render(
        <BoardColumns
            boardsDictionary={boardsDictionary}
            canPrioritize
            canTrigger
            cardHref={(slug) => `/boards/b/cards/${slug}`}
            columnColors={{}}
            columns={groupCardsByColumn(CARDS, config).columns}
            config={config}
            filterActive
            notReady={notReady}
            onMove={vi.fn()}
            onReorder={onReorder}
        />
    );
    return { onReorder };
};

describe("BoardColumns with a filter on", () => {
    it("drops the queue entries from the Tasks card menu and keeps the moves", async () => {
        drawFiltered();
        const menu = await openMenuOf("Título dark");

        expect(
            within(menu)
                .getAllByRole("menuitem")
                .map((item) => item.textContent)
        ).toEqual([
            "Mover para Análise",
            "Mover para Executando",
            "Mover para Concluído",
        ]);
    });

    it("does not reorder when a Tasks card is dropped on another one", () => {
        const { onReorder } = drawFiltered();
        const transfer = dataTransfer();

        fireEvent.dragStart(draggableOf("Título dark"), {
            dataTransfer: transfer,
        });
        fireEvent.drop(draggableOf("Título search"), {
            dataTransfer: transfer,
        });

        expect(onReorder).not.toHaveBeenCalled();
    });

    it("shows the filtered count and the filter empty hint", () => {
        const grouped = groupCardsByColumn(CARDS, config).columns.map((item) =>
            item.column.lane === "tasks"
                ? { ...item, cards: [], total: item.cards.length }
                : item
        );
        render(
            <BoardColumns
                boardsDictionary={boardsDictionary}
                canPrioritize
                canTrigger
                cardHref={(slug) => `/boards/b/cards/${slug}`}
                columnColors={{}}
                columns={grouped}
                config={config}
                filterActive
                notReady={notReady}
                onMove={vi.fn()}
                onReorder={vi.fn()}
            />
        );

        const tasks = columnNamed(TASKS_COLUMN);
        expect(tasks.textContent).toContain("0 de 3");
        expect(within(tasks).getByText("0 de 3 cards")).toBeTruthy();
        expect(
            within(tasks).getByText("Nenhum card neste filtro.")
        ).toBeTruthy();
    });
});
