import type { RunnerDTO } from "@repo/sdk/src/types";
import { describe, expect, it } from "vitest";
import { runnerBoards } from "@/shared/lib/runnerBoards";

const run = (boardId: string, boardName: string | null) => ({
    kind: "card" as const,
    boardId,
    boardName,
    cardId: `${boardId}__x`,
    slug: "x",
    stageKey: "develop",
});

const runner = (overrides: Partial<RunnerDTO>): RunnerDTO => ({
    id: "r",
    name: "mac",
    online: true,
    lastSeenAt: "2026-11-01T12:00:00.000Z",
    createdAt: "2026-11-01T12:00:00.000Z",
    tokenLast4: "abcd",
    version: null,
    kinds: ["card"],
    health: null,
    slots: 2,
    currentRuns: [],
    ...overrides,
});

describe("runnerBoards", () => {
    it("keeps one board per boardId, in run order", () => {
        expect(
            runnerBoards(
                runner({
                    currentRuns: [
                        run("b1", "a/one"),
                        run("b2", "a/two"),
                        run("b1", "a/one"),
                    ],
                })
            )
        ).toEqual([
            { boardId: "b1", boardName: "a/one" },
            { boardId: "b2", boardName: "a/two" },
        ]);
    });

    it("has none for an offline or an idle runner", () => {
        expect(
            runnerBoards(
                runner({ online: false, currentRuns: [run("b1", "a/one")] })
            )
        ).toEqual([]);
        expect(runnerBoards(runner({}))).toEqual([]);
    });

    it("skips a run whose board is gone", () => {
        expect(
            runnerBoards(runner({ currentRuns: [run("b1", null)] }))
        ).toEqual([]);
    });
});
