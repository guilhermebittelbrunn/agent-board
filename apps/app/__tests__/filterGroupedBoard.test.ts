import { EMPTY_CARD_FILTER, parseBoardConfig } from "@repo/kanban-contract";
import type { CardDTO } from "@repo/sdk/src/types";
import { describe, expect, it } from "vitest";
import { filterGroupedBoard } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/filterGroupedBoard";
import { groupCardsByColumn } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/groupCardsByColumn";

const config = parseBoardConfig({
    version: 1,
    name: "sample",
    stages: [{ key: "analyze", column: "Análise", command: "/analyze" }],
}).data;
if (!config) {
    throw new Error("invalid config");
}

const card = (slug: string, overrides: Partial<CardDTO> = {}) =>
    ({
        id: `b__${slug}`,
        boardId: "b",
        slug,
        title: slug,
        spec: {
            path: "p",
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
        stageKey: null,
        state: "idle",
        pendingAsk: null,
        activeRunId: null,
        lastRun: null,
        pullRequest: null,
        discard: null,
        cycleId: null,
        order: 0,
        movedAt: null,
        createdAt: "2026-11-26T10:00:00.000Z",
        ...overrides,
    }) as unknown as CardDTO;

const CARD_COUNT = 3;
const MATCHED_COUNT = 2;
const grouped = groupCardsByColumn(
    [
        card("a", { order: 0 }),
        card("b", { order: 1, cycleId: "c1" }),
        card("c", { order: 2, cycleId: "c1" }),
    ],
    config
);

describe("filterGroupedBoard", () => {
    it("hands back the same object while the filter is empty", () => {
        const result = filterGroupedBoard(grouped, EMPTY_CARD_FILTER, {});

        expect(result.grouped).toBe(grouped);
        expect(result).toMatchObject({
            matched: CARD_COUNT,
            total: CARD_COUNT,
        });
    });

    it("cuts each column and keeps its total", () => {
        const result = filterGroupedBoard(
            grouped,
            { ...EMPTY_CARD_FILTER, cycleIds: ["c1"] },
            {}
        );
        const tasks = result.grouped.columns.find(
            ({ column }) => column.lane === "tasks"
        );

        expect(tasks?.cards.map(({ slug }) => slug)).toEqual(["b", "c"]);
        expect(tasks?.total).toBe(CARD_COUNT);
        expect(result).toMatchObject({
            matched: MATCHED_COUNT,
            total: CARD_COUNT,
        });
        expect(result.grouped.columns).toHaveLength(grouped.columns.length);
    });

    it("keeps the queue position each task had before the cut", () => {
        const result = filterGroupedBoard(
            grouped,
            { ...EMPTY_CARD_FILTER, cycleIds: ["c1"] },
            {}
        );
        const tasks = result.grouped.columns.find(
            ({ column }) => column.lane === "tasks"
        );

        expect(tasks?.sourceIndexes?.get("b__b")).toBe(1);
        expect(tasks?.sourceIndexes?.get("b__c")).toBe(2);
    });
});
