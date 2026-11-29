import { describe, expect, it } from "vitest";
import { parseBoardConfig } from "../src/boardConfig";
import { boardColumns, isCardReady } from "../src/boardLanes";

const config = parseBoardConfig({
    version: 1,
    name: "sample",
    stages: [
        {
            key: "analyze",
            column: "Análise",
            command: "/analyze",
            model: "opus",
            effort: "high",
        },
        { key: "develop", column: "Executando", command: "/develop" },
    ],
});

describe("boardColumns", () => {
    it("puts Drafts and Tasks first, one column per stage in file order, then Done", () => {
        if (!config.success) {
            throw config.error;
        }
        expect(boardColumns(config.data)).toEqual([
            { id: "drafts", lane: "drafts" },
            { id: "tasks", lane: "tasks" },
            {
                id: "stage:analyze",
                lane: "stage",
                stageKey: "analyze",
                title: "Análise",
                command: "/analyze",
                model: "opus",
                effort: "high",
            },
            {
                id: "stage:develop",
                lane: "stage",
                stageKey: "develop",
                title: "Executando",
                command: "/develop",
                model: "sonnet",
                effort: "medium",
            },
            { id: "done", lane: "done" },
        ]);
    });
});

describe("isCardReady", () => {
    const backlog = { readyStatus: "approved", approvableStatus: "proposed" };
    const ready = (
        status: string,
        overrides: Partial<Parameters<typeof isCardReady>[0]> = {}
    ) =>
        isCardReady({
            status,
            backlog,
            approved: false,
            blockers: [],
            orphan: false,
            ...overrides,
        });

    it("is ready with the ready status and no blocker", () => {
        expect(ready("approved")).toBe(true);
        expect(ready("in-progress")).toBe(false);
    });

    it("treats the approvable status as ready only once approved on the board", () => {
        expect(ready("proposed")).toBe(false);
        expect(ready("proposed", { approved: true })).toBe(true);
    });

    it("loses readiness with any blocker", () => {
        const blockers = [{ reason: "dependency_missing", slug: "x" } as const];

        expect(ready("approved", { blockers })).toBe(false);
        expect(ready("proposed", { approved: true, blockers })).toBe(false);
    });

    it("never treats an orphan card as ready", () => {
        expect(ready("approved", { orphan: true })).toBe(false);
    });
});
