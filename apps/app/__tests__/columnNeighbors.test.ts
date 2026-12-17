import { describe, expect, it } from "vitest";
import { columnNeighbors } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/columnNeighbors";
import { RUN_CONFIG, runCard } from "./runCardFixtures";

const slugs = (neighbors: ReturnType<typeof columnNeighbors>) => [
    neighbors.previous?.slug ?? null,
    neighbors.next?.slug ?? null,
];

const inAnalyze = (slug: string, movedAt: string) =>
    runCard(slug, { stageKey: "analyze", movedAt });

describe("columnNeighbors", () => {
    const column = [
        inAnalyze("a", "2026-11-26T10:00:00.000Z"),
        inAnalyze("b", "2026-11-26T11:00:00.000Z"),
        inAnalyze("c", "2026-11-26T12:00:00.000Z"),
    ];

    it("gives both neighbors in the middle of a stage column, by movedAt", () => {
        const [, middle] = column;
        expect(slugs(columnNeighbors(column, middle, RUN_CONFIG))).toEqual([
            "a",
            "c",
        ]);
    });

    it("has no previous on the first card and no next on the last", () => {
        expect(slugs(columnNeighbors(column, column[0], RUN_CONFIG))).toEqual([
            null,
            "b",
        ]);
        expect(slugs(columnNeighbors(column, column[2], RUN_CONFIG))).toEqual([
            "b",
            null,
        ]);
    });

    it("has no neighbors for a card alone in its column", () => {
        const [alone] = column;
        expect(columnNeighbors([alone], alone, RUN_CONFIG)).toEqual({
            previous: null,
            next: null,
        });
    });

    it("uses the column of the opened card when the list still shows it elsewhere", () => {
        const stale = runCard("b", { lane: "done", stageKey: null });
        const fresh = column[1];
        const list = [column[0], stale, column[2]];
        expect(slugs(columnNeighbors(list, fresh, RUN_CONFIG))).toEqual([
            "a",
            "c",
        ]);
    });

    it("places a card the list does not have in its own column", () => {
        const list = [column[0], column[2]];
        expect(slugs(columnNeighbors(list, column[1], RUN_CONFIG))).toEqual([
            "a",
            "c",
        ]);
    });

    it("orders Tasks by queue order", () => {
        const task = (slug: string, order: number) =>
            runCard(slug, { lane: "tasks", stageKey: null, order });
        const list = [task("x", 2), task("y", 0), task("z", 1)];
        expect(slugs(columnNeighbors(list, list[2], RUN_CONFIG))).toEqual([
            "y",
            "x",
        ]);
    });

    it("orders Drafts from the newest", () => {
        const draft = (slug: string, createdAt: string) =>
            runCard(slug, { lane: "drafts", stageKey: null, createdAt });
        const list = [
            draft("old", "2026-11-20T10:00:00.000Z"),
            draft("mid", "2026-11-22T10:00:00.000Z"),
            draft("new", "2026-11-24T10:00:00.000Z"),
        ];
        expect(slugs(columnNeighbors(list, list[1], RUN_CONFIG))).toEqual([
            "new",
            "old",
        ]);
    });

    it("follows the groups of Not ready, not the queue order", () => {
        const notReady = (slug: string, order: number, orphan: boolean) =>
            runCard(slug, {
                lane: "tasks",
                stageKey: null,
                ready: false,
                orphan,
                order,
            });
        const list = [
            notReady("orphan", 0, true),
            notReady("approvable", 1, false),
        ];
        expect(slugs(columnNeighbors(list, list[0], RUN_CONFIG))).toEqual([
            "approvable",
            null,
        ]);
    });

    it("keeps the cards of a stage removed from board.yml together", () => {
        const gone = (slug: string, movedAt: string) =>
            runCard(slug, { stageKey: "removed", movedAt });
        const list = [
            gone("p", "2026-11-26T10:00:00.000Z"),
            gone("q", "2026-11-26T11:00:00.000Z"),
        ];
        expect(slugs(columnNeighbors(list, list[0], RUN_CONFIG))).toEqual([
            null,
            "q",
        ]);
    });
});
