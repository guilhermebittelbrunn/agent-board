import { describe, expect, it } from "vitest";
import {
    SPLIT_PARTS_MAX,
    type SplitPart,
    splitDiscardReason,
    splitDraftsRefusal,
    splitPartsSchema,
    splitProblem,
    unselectedDependencies,
} from "../src/requestSplit";

const TOO_MANY = 7;
const SOME_PARTS = 3;
const TITLE_OVER = 141;
const REQUEST_OVER = 4001;

const part = (slug: string, dependsOn: string[] = []): SplitPart => ({
    slug,
    title: slug,
    summary: "summary",
    request: "request",
    dependsOn,
});

describe("splitPartsSchema", () => {
    const parts = (count: number) =>
        Array.from({ length: count }, (_, index) => part(`part-${index}`));

    it("accepts two to six parts", () => {
        expect(splitPartsSchema.safeParse(parts(2)).success).toBe(true);
        expect(splitPartsSchema.safeParse(parts(SPLIT_PARTS_MAX)).success).toBe(
            true
        );
        expect(splitPartsSchema.safeParse(parts(1)).success).toBe(false);
        expect(splitPartsSchema.safeParse(parts(TOO_MANY)).success).toBe(false);
    });

    it.each([
        ["title", "a".repeat(TITLE_OVER)],
        ["request", "a".repeat(REQUEST_OVER)],
        ["slug", "Not Kebab"],
    ])("refuses an out of bounds %s", (field, value) => {
        const [first, second] = parts(2);
        expect(
            splitPartsSchema.safeParse([{ ...first, [field]: value }, second])
                .success
        ).toBe(false);
    });
});

describe("splitProblem", () => {
    it("accepts dependencies on earlier parts", () => {
        expect(splitProblem([part("a"), part("b", ["a"])])).toBeNull();
    });

    it.each([
        [[part("a"), part("a")], "duplicate_slug"],
        [[part("a"), part("b", ["z"])], "unknown_dependency"],
        [[part("a", ["b"]), part("b")], "dependency_not_before"],
        [[part("a", ["a"]), part("b")], "dependency_not_before"],
    ])("names what is wrong", (parts, reason) => {
        expect(splitProblem(parts)?.reason).toBe(reason);
    });
});

describe("splitDraftsRefusal", () => {
    const card = {
        lane: "drafts" as const,
        state: "idle" as const,
        pendingAsk: null,
        activeRunId: null,
        lastRun: {
            stageKey: "spec",
            status: "finished",
            outcome: "success",
        } as never,
        split: { runId: "r1", decidedAt: null },
    };

    it("accepts the pending split of the same round", () => {
        expect(splitDraftsRefusal(card, "r1")).toBeNull();
    });

    it.each([
        [
            { split: { runId: "r1", decidedAt: "2026-01-01" } },
            "CARD_SPLIT_ALREADY_DECIDED",
        ],
        [{ lane: "tasks" as const }, "CARD_NOT_DRAFT"],
        [{ activeRunId: "r2" }, "CARD_SPLIT_NOT_READY"],
        [{ split: null }, "CARD_SPLIT_NOT_READY"],
        [{ split: { runId: "r2", decidedAt: null } }, "CARD_SPLIT_CHANGED"],
    ])("refuses %o", (change, code) => {
        expect(splitDraftsRefusal({ ...card, ...change }, "r1")).toBe(code);
    });
});

describe("split helpers", () => {
    it("lists the direct dependencies left out", () => {
        const parts = [part("a"), part("b", ["a"]), part("c", ["b"])];
        expect(unselectedDependencies(parts, new Set(["b", "c"]))).toEqual([
            { slug: "b", dependency: "a" },
        ]);
    });

    it("writes the discard reason in singular and plural", () => {
        expect(splitDiscardReason(1)).toBe("Dividido em 1 tarefa");
        expect(splitDiscardReason(SOME_PARTS)).toBe("Dividido em 3 tarefas");
    });
});
