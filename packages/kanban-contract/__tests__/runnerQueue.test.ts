/** biome-ignore-all lint/style/noMagicNumbers: ids, ranks and counts de fixture, sem significado fora do caso. */
import { describe, expect, it } from "vitest";
import {
    compareRunnerQueue,
    RUNNER_QUEUE_MAX,
    reorderRunnerQueueSchema,
    rerankRunnerQueue,
    runnerQueueKey,
} from "../src/runnerQueue";

const run = (id: string, over: Record<string, unknown> = {}) => ({
    id,
    queueRank: null,
    startedAt: "2026-12-18T10:00:00.000Z",
    queuedAt: "2026-12-18T09:00:00.000Z",
    ...over,
});

describe("runnerQueueKey", () => {
    it("uses the stored rank first", () => {
        expect(runnerQueueKey(run("a", { queueRank: 5 }))).toBe(5);
    });

    it("falls back to startedAt, then queuedAt", () => {
        expect(runnerQueueKey(run("a"))).toBe(
            Date.parse("2026-12-18T10:00:00.000Z")
        );
        expect(runnerQueueKey(run("a", { startedAt: null }))).toBe(
            Date.parse("2026-12-18T09:00:00.000Z")
        );
    });
});

describe("compareRunnerQueue", () => {
    it("orders by key, then id", () => {
        const sorted = [run("b"), run("a"), run("c", { queueRank: 1 })].sort(
            compareRunnerQueue
        );
        expect(sorted.map((item) => item.id)).toEqual(["c", "a", "b"]);
    });
});

describe("rerankRunnerQueue", () => {
    it("hands the existing keys out in the new order and reports only changes", () => {
        const current = [
            { id: "a", key: 10 },
            { id: "b", key: 20 },
            { id: "c", key: 30 },
        ];
        const changed = rerankRunnerQueue(current, ["c", "a", "b"]);
        expect(Object.fromEntries(changed)).toEqual({ c: 10, a: 20, b: 30 });
        expect(rerankRunnerQueue(current, ["a", "b", "c"]).size).toBe(0);
    });

    it("keeps keys strictly increasing when they tie", () => {
        const current = [
            { id: "a", key: 10 },
            { id: "b", key: 10 },
        ];
        const changed = rerankRunnerQueue(current, ["b", "a"]);
        expect(changed.has("b")).toBe(false);
        expect(changed.get("a")).toBe(11);
    });
});

describe("reorderRunnerQueueSchema", () => {
    it("accepts a list of distinct ids", () => {
        expect(
            reorderRunnerQueueSchema.safeParse({ runIds: ["a", "b"] }).success
        ).toBe(true);
    });

    it("refuses empty, repeated and oversized lists", () => {
        expect(reorderRunnerQueueSchema.safeParse({ runIds: [] }).success).toBe(
            false
        );
        expect(
            reorderRunnerQueueSchema.safeParse({ runIds: ["a", "a"] }).success
        ).toBe(false);
        const many = Array.from(
            { length: RUNNER_QUEUE_MAX + 1 },
            (_, i) => `r${i}`
        );
        expect(
            reorderRunnerQueueSchema.safeParse({ runIds: many }).success
        ).toBe(false);
    });
});
