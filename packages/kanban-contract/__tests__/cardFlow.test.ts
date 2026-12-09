import { describe, expect, it } from "vitest";
import type { BoardConfig } from "../src/boardConfig";
import {
    type CardFlowDestination,
    type CardFlowPosition,
    flowOrderOf,
    stageOrderRefusal,
} from "../src/cardFlow";

const stages = ["a", "b", "c", "d"].map((key) => ({
    key,
})) as BoardConfig["stages"];
const sequential = { stages, flow: { order: "sequential" } } as const;

type Outcome = "success" | "failed" | "needs_input" | "needs_rework";

const inStage = (
    stageKey: string,
    lastRun: {
        stageKey: string;
        status: "finished" | "stopped";
        outcome: Outcome | null;
    } | null
): CardFlowPosition => ({ lane: "stage", stageKey, lastRun });
const succeeded = (stageKey: string) =>
    inStage(stageKey, { stageKey, status: "finished", outcome: "success" });
const tasks: CardFlowPosition = {
    lane: "tasks",
    stageKey: null,
    lastRun: null,
};
const to = (stageKey: string): CardFlowDestination => ({
    lane: "stage",
    stageKey,
});
const done: CardFlowDestination = { lane: "done" };
const backlog: CardFlowDestination = { lane: "tasks" };

const cases: [string, CardFlowPosition, CardFlowDestination, string | null][] =
    [
        ["tasks to first stage", tasks, to("a"), null],
        ["tasks to second stage", tasks, to("b"), "a"],
        ["tasks to fourth stage", tasks, to("d"), "a"],
        ["tasks to done", tasks, done, null],
        ["success to next", succeeded("b"), to("c"), null],
        ["success to two ahead", succeeded("b"), to("d"), "c"],
        [
            "failed to next",
            inStage("b", {
                stageKey: "b",
                status: "finished",
                outcome: "failed",
            }),
            to("c"),
            "b",
        ],
        [
            "needs_input to next",
            inStage("b", {
                stageKey: "b",
                status: "finished",
                outcome: "needs_input",
            }),
            to("c"),
            "b",
        ],
        [
            "needs_rework to next",
            inStage("b", {
                stageKey: "b",
                status: "finished",
                outcome: "needs_rework",
            }),
            to("c"),
            "b",
        ],
        [
            "stopped to next",
            inStage("b", { stageKey: "b", status: "stopped", outcome: null }),
            to("c"),
            "b",
        ],
        ["no run to next", inStage("b", null), to("c"), "b"],
        ["run again", inStage("b", null), to("b"), null],
        ["back to earlier stage", inStage("c", null), to("a"), null],
        ["back to tasks", inStage("c", null), backlog, null],
        [
            "awaiting approval, approve",
            inStage("b", {
                stageKey: "a",
                status: "finished",
                outcome: "success",
            }),
            to("b"),
            null,
        ],
        [
            "awaiting approval, skip",
            inStage("b", {
                stageKey: "a",
                status: "finished",
                outcome: "success",
            }),
            to("c"),
            "b",
        ],
        ["done from middle stage", succeeded("b"), done, "c"],
        [
            "done from last stage after failure",
            inStage("d", {
                stageKey: "d",
                status: "finished",
                outcome: "failed",
            }),
            done,
            null,
        ],
        [
            "back from done",
            { lane: "done", stageKey: null, lastRun: null },
            to("c"),
            null,
        ],
        ["stage removed from board.yml", inStage("x", null), to("d"), null],
        [
            "drafts",
            { lane: "drafts", stageKey: "spec", lastRun: null },
            to("d"),
            null,
        ],
        [
            "discarded",
            { lane: "discarded", stageKey: null, lastRun: null },
            to("d"),
            null,
        ],
    ];

describe("stageOrderRefusal", () => {
    it.each(cases)("%s", (_name, card, destination, pending) => {
        const refusal = stageOrderRefusal(card, destination, sequential);
        expect(refusal?.pendingStageKey ?? null).toBe(pending);
        if (refusal) {
            expect(refusal.code).toBe("CARD_STAGE_OUT_OF_ORDER");
        }
    });

    it("allows anything with flow.order free", () => {
        expect(
            stageOrderRefusal(tasks, to("d"), {
                stages,
                flow: { order: "free" },
            })
        ).toBeNull();
    });

    it("falls back to sequential when the stored config has no flow", () => {
        expect(
            stageOrderRefusal(tasks, to("c"), { stages })?.pendingStageKey
        ).toBe("a");
        expect(flowOrderOf({})).toBe("sequential");
    });
});
