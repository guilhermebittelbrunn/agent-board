import { describe, expect, it } from "vitest";
import { advanceCycle, type CycleState, stopCycleItems } from "../src/cycle";
import { resolvePullRequestClosure } from "../src/pullRequest";

const AT = "2027-01-02T05:00:00.000Z";
const item = (slug: string, status: "running" | "pending") => ({
    slug,
    status,
    code: null,
    startedAt: null,
    endedAt: null,
    contendsOn: [],
});
const cycle: CycleState = {
    status: "running",
    endReason: null,
    options: {
        until: "testing",
        concurrency: 1,
        onFailure: "stop",
        requestedExecutor: "auto",
    },
    items: [item("first", "running"), item("second", "pending")],
};

describe("a task waiting to be merged into the cycle branch", () => {
    const waiting = advanceCycle(
        cycle,
        { slug: "first", result: "integrating" },
        AT
    );

    it("keeps its slot and joins the queue", () => {
        expect(waiting.start).toEqual([]);
        expect(waiting.ended).toBe(false);
        expect(waiting.cycle.items[0]).toMatchObject({
            status: "integrating",
            integration: { step: "queued", queuedAt: AT },
        });
    });

    it("applies onFailure when the merge is given up", () => {
        const failed = advanceCycle(
            waiting.cycle,
            { slug: "first", result: "failed" },
            AT
        );

        expect(failed.cycle.status).toBe("stopped");
        expect(failed.cycle.items[0]?.integration).toBeNull();
        expect(failed.cycle.items[1]?.status).toBe("skipped");
    });

    it("is stopped with the cycle", () => {
        expect(stopCycleItems(waiting.cycle.items, AT)[0]).toMatchObject({
            status: "stopped",
            integration: null,
        });
    });
});

describe("closing the pull request a task has against its cycle branch", () => {
    const card = (state: "working" | "left", pr: "merged" | "closed") => ({
        lane: "stage" as const,
        stageKey: "pr",
        activeRunId: null,
        pullRequest: { state: pr },
        cycleWork: { state, branch: "cycle/x" },
    });

    it("never delivers the card", () => {
        expect(
            resolvePullRequestClosure(card("working", "merged"), "pr")
        ).toBeNull();
        expect(
            resolvePullRequestClosure(card("left", "merged"), "pr")
        ).toBeNull();
    });

    it("returns a task that left the cycle when its pull request is closed", () => {
        expect(resolvePullRequestClosure(card("left", "closed"), "pr")).toEqual(
            { lane: "tasks" }
        );
    });
});
