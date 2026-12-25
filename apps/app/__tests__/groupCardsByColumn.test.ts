import { globalTranslations } from "@repo/internationalization/translations/global";
import { parseBoardConfig } from "@repo/kanban-contract";
import type { CardDTO } from "@repo/sdk/src/types";
import { describe, expect, it } from "vitest";
import { boardColumnTitle } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/boardColumnTitle";
import {
    groupCardsByColumn,
    hasCardOnBoard,
    moveTargetOf,
    reorderedSlugs,
} from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/groupCardsByColumn";

const config = parseBoardConfig({
    version: 1,
    name: "sample",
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
    title: slug,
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

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;

const REMOVED_COLUMN_FROM_END = 3;

const slugsByColumn = (cards: CardDTO[]) =>
    groupCardsByColumn(cards, config).columns.map(
        ({ column, cards: inColumn }) => [
            column.id,
            inColumn.map((item) => item.slug),
        ]
    );

describe("groupCardsByColumn", () => {
    it("puts Drafts, then Tasks in the board's order, then each stage, then Done", () => {
        expect(
            slugsByColumn([
                card("b", { order: 1 }),
                card("a", { order: 0 }),
                card("c", { lane: "stage", stageKey: "develop" }),
                card("d", { lane: "done" }),
            ])
        ).toEqual([
            ["drafts", []],
            ["tasks", ["a", "b"]],
            ["stage:analyze", []],
            ["stage:develop", ["c"]],
            ["done", ["d"]],
            ["discarded", []],
        ]);
    });

    it("puts the cards that are not ready in a column between Drafts and Tasks", () => {
        const grouped = groupCardsByColumn(
            [
                card("ready"),
                card("proposed", { ready: false }),
                card("orphan", { ready: false, orphan: true, order: 3 }),
            ],
            config
        );

        expect(grouped.columns.map(({ column }) => column.id)).toEqual([
            "drafts",
            "not-ready",
            "tasks",
            "stage:analyze",
            "stage:develop",
            "done",
            "discarded",
        ]);
        expect(grouped.columns[1]?.cards.map((item) => item.slug)).toEqual([
            "proposed",
            "orphan",
        ]);
        expect(grouped.columns[2]?.cards.map((item) => item.slug)).toEqual([
            "ready",
        ]);
        expect(grouped.notReady.map((item) => item.slug)).toEqual([
            "proposed",
            "orphan",
        ]);
    });

    it("leaves the not-ready column out when every card is ready", () => {
        expect(slugsByColumn([card("ready")]).map(([id]) => id)).not.toContain(
            "not-ready"
        );
    });

    it("gives the not-ready column no drop target and the title of the card page", () => {
        const notReady = groupCardsByColumn(
            [card("proposed", { ready: false })],
            config
        ).columns[1];

        expect(notReady?.column.id).toBe("not-ready");
        expect(notReady && moveTargetOf(notReady.column)).toBeNull();
        expect(
            notReady && boardColumnTitle(notReady.column, boardsDictionary)
        ).toBe("Não prontas");
    });

    it("lists drafts newest first, in a column nobody drops into", () => {
        const grouped = groupCardsByColumn(
            [
                card("older", {
                    lane: "drafts",
                    stageKey: "spec",
                    ready: false,
                    createdAt: "2026-11-26T09:00:00.000Z",
                }),
                card("newer", {
                    lane: "drafts",
                    stageKey: "spec",
                    ready: false,
                    createdAt: "2026-11-26T12:00:00.000Z",
                }),
            ],
            config
        );
        const drafts = grouped.columns[0];

        expect(drafts?.column.id).toBe("drafts");
        expect(drafts?.cards.map((item) => item.slug)).toEqual([
            "newer",
            "older",
        ]);
        expect(drafts && moveTargetOf(drafts.column)).toBeNull();
        expect(grouped.notReady).toEqual([]);
    });

    it("keeps drafts created together in their part order", () => {
        const part = (slug: string, order: number) =>
            card(slug, {
                lane: "drafts",
                stageKey: "spec",
                ready: false,
                order,
            });

        expect(
            groupCardsByColumn(
                [part("alpha", 1), part("zulu", 0)],
                config
            ).columns[0]?.cards.map((item) => item.slug)
        ).toEqual(["zulu", "alpha"]);
    });

    it("orders stage columns by the oldest move first", () => {
        expect(
            slugsByColumn([
                card("late", {
                    lane: "done",
                    movedAt: "2026-11-26T12:00:00.000Z",
                }),
                card("early", {
                    lane: "done",
                    movedAt: "2026-11-26T09:00:00.000Z",
                }),
            ]).at(-2)
        ).toEqual(["done", ["early", "late"]]);
    });

    it("puts discarded cards last, newest first, and never as a drop target", () => {
        const discard = (at: string) => ({
            reason: "no longer needed",
            stageKey: null,
            by: { kind: "person" as const, userId: "u", login: "ana" },
            at,
            pending: false,
            recorded: null,
        });
        const grouped = groupCardsByColumn(
            [
                card("old", {
                    lane: "discarded",
                    discard: discard("2026-11-26T09:00:00.000Z"),
                    movedAt: "2026-11-26T09:00:00.000Z",
                }),
                card("new", {
                    lane: "discarded",
                    discard: discard("2026-11-26T12:00:00.000Z"),
                    movedAt: "2026-11-26T12:00:00.000Z",
                }),
            ],
            config
        );
        const last = grouped.columns.at(-1);

        expect(last?.column.id).toBe("discarded");
        expect(last?.cards.map((item) => item.slug)).toEqual(["new", "old"]);
        expect(last && moveTargetOf(last.column)).toBeNull();
    });

    it("gives a card in a removed stage its own column instead of dropping it", () => {
        const grouped = groupCardsByColumn(
            [card("lost", { lane: "stage", stageKey: "deploy" })],
            config
        );
        const removed = grouped.columns.at(-REMOVED_COLUMN_FROM_END);

        expect(removed?.column).toMatchObject({
            id: "removed:deploy",
            removed: true,
        });
        expect(removed?.cards.map((item) => item.slug)).toEqual(["lost"]);
        expect(removed && moveTargetOf(removed.column)).toBeNull();
    });
});

describe("hasCardOnBoard", () => {
    it("ignores the not-ready column", () => {
        const onlyNotReady = groupCardsByColumn(
            [card("proposed", { ready: false })],
            config
        );

        expect(hasCardOnBoard(onlyNotReady)).toBe(false);
    });

    it("is true once a ready card is on the board", () => {
        const withReady = groupCardsByColumn(
            [card("proposed", { ready: false }), card("ready")],
            config
        );

        expect(hasCardOnBoard(withReady)).toBe(true);
    });
});

describe("reorderedSlugs", () => {
    const queue = [card("a"), card("b"), card("c")];

    it("moves a slug to the new index", () => {
        expect(reorderedSlugs(queue, "c", 0)).toEqual(["c", "a", "b"]);
        expect(reorderedSlugs(queue, "a", 1)).toEqual(["b", "a", "c"]);
    });

    it("returns null when the card stays where it is", () => {
        expect(reorderedSlugs(queue, "a", 0)).toBeNull();
        expect(reorderedSlugs(queue, "nope", 0)).toBeNull();
    });
});
