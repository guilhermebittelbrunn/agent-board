import { globalTranslations } from "@repo/internationalization/translations/global";
import { parseBoardConfig } from "@repo/kanban-contract";
import type { CardDTO } from "@repo/sdk/src/types";
import {
    act,
    cleanup,
    fireEvent,
    render,
    screen,
} from "@testing-library/react";
import { Profiler, type ProfilerOnRenderCallback } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const counts = vi.hoisted(() => ({
    cards: new Map<string, number>(),
    columns: new Map<string, number>(),
}));

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useBoardDispatchPause",
    () => ({
        useBoardDispatchPause: () => null,
    })
);

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardCardItem",
    async (importOriginal) => {
        const actual =
            await importOriginal<
                typeof import("@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardCardItem")
            >();
        const Real = actual.BoardCardItem;
        return {
            ...actual,
            BoardCardItem: (props: Parameters<typeof Real>[0]) => {
                counts.cards.set(
                    props.card.id,
                    (counts.cards.get(props.card.id) ?? 0) + 1
                );
                return <Real {...props} />;
            },
        };
    }
);

vi.mock(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardColumn",
    async (importOriginal) => {
        const actual =
            await importOriginal<
                typeof import("@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardColumn")
            >();
        const Real = actual.BoardColumn;
        const { Profiler: ColumnProfiler } = await import("react");
        return {
            ...actual,
            // The column reads the drop target from a store, so it re-renders without this
            // wrapper re-rendering: the Profiler counts every commit inside the column.
            BoardColumn: (props: Parameters<typeof Real>[0]) => (
                <ColumnProfiler
                    id={props.column.id}
                    onRender={(id) => {
                        counts.columns.set(
                            id,
                            (counts.columns.get(id) ?? 0) + 1
                        );
                    }}
                >
                    <Real {...props} />
                </ColumnProfiler>
            ),
        };
    }
);

const { BoardColumns } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardColumns"
);
const { groupCardsByColumn } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/groupCardsByColumn"
);
const { BoardAnnouncer } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/BoardAnnouncer"
);
const { useBoardAnnouncerStore } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(stores)/boardAnnouncerStore"
);
const { useStageRunDialogStore } = await import(
    "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(stores)/stageRunDialogStore"
);

/** `RENDER_COUNT_REPORT=1` prints the counts without asserting, to record a baseline. */
const REPORT = process.env.RENDER_COUNT_REPORT === "1";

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

const CARDS_PER_COLUMN = 10;

const card = (slug: string, overrides: Partial<CardDTO>): CardDTO => ({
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

const PLACEMENTS: [string, Partial<CardDTO>][] = [
    ["draft", { lane: "drafts" }],
    ["pending", { ready: false }],
    ["task", {}],
    ["analyze", { lane: "stage", stageKey: "analyze" }],
    ["develop", { lane: "stage", stageKey: "develop" }],
    ["done", { lane: "done" }],
];

const CARDS = PLACEMENTS.flatMap(([prefix, overrides]) =>
    Array.from({ length: CARDS_PER_COLUMN }, (_, index) =>
        card(`${prefix}-${index}`, { order: index, ...overrides })
    )
);

let renderDuration = 0;
const onRender: ProfilerOnRenderCallback = (_id, _phase, actualDuration) => {
    renderDuration += actualDuration;
};

const cardHref = (slug: string) => `/boards/b/cards/${slug}`;
const notReady = {
    backlog: { approvableStatus: "proposed", doneStatus: "done" },
    canApprove: true,
    approvingSlug: null,
    onApprove: vi.fn(),
};

/** The same callbacks on every render, as the board page keeps them, so only the cards may change. */
const draw = (boardConfig = config) => {
    const onMove = vi.fn();
    const onReorder = vi.fn();
    const tree = (cards: CardDTO[]) => (
        <>
            <Profiler id="board" onRender={onRender}>
                <BoardColumns
                    boardsDictionary={boardsDictionary}
                    canPrioritize
                    canTrigger
                    cardHref={cardHref}
                    columnColors={{}}
                    columns={groupCardsByColumn(cards, config).columns}
                    config={boardConfig}
                    notReady={notReady}
                    onMove={onMove}
                    onReorder={onReorder}
                />
            </Profiler>
            <BoardAnnouncer />
        </>
    );
    const view = render(tree(CARDS));
    return {
        onMove,
        columnCount: groupCardsByColumn(CARDS, config).columns.length,
        redraw: (cards: CardDTO[]) => view.rerender(tree(cards)),
    };
};

const resetCounts = () => {
    counts.cards.clear();
    counts.columns.clear();
    renderDuration = 0;
};

const total = (map: Map<string, number>) =>
    [...map.values()].reduce((sum, value) => sum + value, 0);

const record = (scenario: string) => {
    const snapshot = {
        cardRenders: total(counts.cards),
        cardsRendered: counts.cards.size,
        columnRenders: total(counts.columns),
        columnsRendered: counts.columns.size,
        renderMs: Number(renderDuration.toFixed(2)),
    };
    if (REPORT) {
        console.info(`[render-count] ${scenario}`, JSON.stringify(snapshot));
    }
    return snapshot;
};

const dataTransfer = () => ({
    setData: vi.fn(),
    getData: vi.fn(),
    effectAllowed: "",
    dropEffect: "",
});

const draggableOf = (title: string) => {
    const element = screen
        .getByRole("link", { name: title })
        .closest("[draggable]");
    if (!element) {
        throw new Error(`no draggable card for ${title}`);
    }
    return element;
};

const columnNamed = (name: RegExp) => screen.getByRole("region", { name });

const ANALYSIS_COLUMN = /^Análise/;
const DEVELOP_COLUMN = /^Executando/;
const DONE_COLUMN = /^Concluído/;
// Entering Análise re-renders it; each later move re-renders the column left and the one entered.
const COLUMN_RENDERS_OVER_THREE = 5;
const COLUMNS_OVER_THREE = 3;

beforeEach(resetCounts);
afterEach(cleanup);

describe("board render counts while dragging", () => {
    it("draws the fixture board: 6 columns and an empty Discarded one, 10 cards in each", () => {
        const { columnCount } = draw();

        expect(columnCount).toBe(PLACEMENTS.length + 1);
        expect(counts.columns.size).toBe(PLACEMENTS.length);
        // The Not ready column draws its own list, not BoardCardItem.
        expect(counts.cards.size).toBe(
            (PLACEMENTS.length - 1) * CARDS_PER_COLUMN
        );
    });

    it("scenario 1: starting a drag re-renders only the dragged card", () => {
        draw();
        resetCounts();

        fireEvent.dragStart(draggableOf("Título task-3"), {
            dataTransfer: dataTransfer(),
        });

        record("1 dragstart");
        if (!REPORT) {
            expect([...counts.cards.keys()]).toEqual(["b__task-3"]);
            expect([...counts.columns.keys()]).toEqual(["tasks"]);
        }
    });

    it("scenario 2: passing over three columns re-renders only the columns that gain or lose the highlight", () => {
        draw();
        const transfer = dataTransfer();
        fireEvent.dragStart(draggableOf("Título task-3"), {
            dataTransfer: transfer,
        });
        resetCounts();

        for (const name of [ANALYSIS_COLUMN, DEVELOP_COLUMN, DONE_COLUMN]) {
            fireEvent.dragOver(columnNamed(name), { dataTransfer: transfer });
        }

        const result = record("2 dragover x3");
        if (!REPORT) {
            expect(result.cardRenders).toBe(0);
            expect(result.columnRenders).toBe(COLUMN_RENDERS_OVER_THREE);
            expect(result.columnsRendered).toBe(COLUMNS_OVER_THREE);
        }
    });

    it("scenario 3: dropping re-renders only the target column and the dragged card's column", () => {
        const { onMove } = draw();
        const transfer = dataTransfer();
        fireEvent.dragStart(draggableOf("Título task-3"), {
            dataTransfer: transfer,
        });
        const done = columnNamed(DONE_COLUMN);
        fireEvent.dragOver(done, { dataTransfer: transfer });
        resetCounts();

        fireEvent.drop(done, { dataTransfer: transfer });

        const result = record("3 drop");
        expect(onMove).toHaveBeenCalledTimes(1);
        if (!REPORT) {
            expect([...counts.cards.keys()]).toEqual(["b__task-3"]);
            expect([...counts.columns.keys()].sort()).toEqual([
                "done",
                "tasks",
            ]);
            expect(result.columnRenders).toBe(2);
        }
    });
});

describe("board render counts when the stage order blocks a column", () => {
    it("starting a drag re-renders the dragged card, its column and the blocked column only", () => {
        draw({ ...config, flow: { order: "sequential" } });
        resetCounts();

        fireEvent.dragStart(draggableOf("Título task-3"), {
            dataTransfer: dataTransfer(),
        });

        expect([...counts.cards.keys()]).toEqual(["b__task-3"]);
        expect([...counts.columns.keys()].sort()).toEqual([
            "stage:develop",
            "tasks",
        ]);
    });
});

describe("board render counts outside a drag", () => {
    it("scenario 4: a poll that changes one card re-renders only that card", () => {
        const { redraw } = draw();
        resetCounts();

        const changedId = "b__analyze-4";
        redraw(
            CARDS.map((item) =>
                item.id === changedId ? { ...item, state: "running" } : item
            )
        );

        record("4 poll with one changed card");
        if (!REPORT) {
            expect([...counts.cards.keys()]).toEqual([changedId]);
            expect(counts.cards.get(changedId)).toBe(1);
        }
    });

    it("announcing a move re-renders no column and no card", () => {
        draw();
        resetCounts();

        act(() => {
            useBoardAnnouncerStore.getState().announce("Card movido");
        });

        record("announce");
        expect(screen.getByText("Card movido")).toBeTruthy();
        if (!REPORT) {
            expect(counts.cards.size).toBe(0);
            expect(counts.columns.size).toBe(0);
        }
        useBoardAnnouncerStore.getState().reset();
    });

    it("opening the trigger confirmation re-renders no column and no card", () => {
        draw();
        resetCounts();

        act(() => {
            useStageRunDialogStore.getState().requestTrigger({
                card: CARDS[20] as CardDTO,
                stageKey: "analyze",
                kind: "drag",
            });
        });

        record("open trigger dialog");
        if (!REPORT) {
            expect(counts.cards.size).toBe(0);
            expect(counts.columns.size).toBe(0);
        }
        useStageRunDialogStore.getState().reset();
    });
});
