import type { CycleDTO } from "@repo/sdk/src/types";
import { describe, expect, it } from "vitest";
import {
    cardCycleMark,
    pausedCycleIds,
    pendingCycleBySlug,
} from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/cardCycleMark";

type Item = CycleDTO["items"][number]["status"];

const cycle = (
    id: string,
    status: CycleDTO["status"],
    items: Record<string, Item>
) => ({
    id,
    status,
    items: Object.entries(items).map(([slug, itemStatus]) => ({
        slug,
        title: slug,
        status: itemStatus,
        code: null,
        startedAt: null,
        endedAt: null,
        contendsOn: [],
        removedByLogin: null,
    })),
});

describe("pendingCycleBySlug", () => {
    it("marks pending items of a running and of a queued cycle", () => {
        const pending = pendingCycleBySlug([
            cycle("c1", "running", { a: "running", b: "pending" }),
            cycle("c2", "queued", { c: "pending" }),
        ]);

        expect(pending.get("b")).toBe("c1");
        expect(pending.get("c")).toBe("c2");
        expect(pending.has("a")).toBe(false);
    });

    it("ignores items that already left pending", () => {
        const pending = pendingCycleBySlug([
            cycle("c1", "running", {
                a: "running",
                b: "done",
                c: "skipped",
                d: "failed",
            }),
        ]);

        expect(pending.size).toBe(0);
    });

    it("keeps the pending items of a paused cycle", () => {
        expect(
            pendingCycleBySlug([cycle("c1", "paused", { a: "pending" })]).get(
                "a"
            )
        ).toBe("c1");
    });

    it("drops the mark of an item taken out of the cycle", () => {
        const pending = pendingCycleBySlug([
            cycle("c1", "running", { a: "removed" }),
        ]);

        expect(pending.size).toBe(0);
    });

    it("ignores cycles that stopped or finished", () => {
        const pending = pendingCycleBySlug([
            cycle("c1", "stopped", { a: "pending" }),
            cycle("c2", "finished", { b: "pending" }),
        ]);

        expect(pending.size).toBe(0);
    });

    it("is empty without cycles", () => {
        expect(pendingCycleBySlug([]).size).toBe(0);
    });
});

describe("cardCycleMark", () => {
    const pending = new Map([["waiting", "c1"]]);

    it("prefers the cycle that already runs the card", () => {
        expect(
            cardCycleMark({ slug: "waiting", cycleId: "c9" }, pending)
        ).toEqual({ cycleId: "c9", pending: false, paused: false });
    });

    it("marks a card waiting in the queue of a cycle", () => {
        expect(
            cardCycleMark({ slug: "waiting", cycleId: null }, pending)
        ).toEqual({ cycleId: "c1", pending: true, paused: false });
    });

    it("marks the card of a paused cycle, running or waiting", () => {
        const paused = pausedCycleIds([
            cycle("c1", "paused", {}),
            cycle("c9", "running", {}),
        ]);

        expect(paused.has("c1")).toBe(true);
        expect(
            cardCycleMark({ slug: "x", cycleId: "c1" }, pending, paused)
        ).toMatchObject({ pending: false, paused: true });
        expect(
            cardCycleMark({ slug: "waiting", cycleId: null }, pending, paused)
        ).toMatchObject({ pending: true, paused: true });
        expect(
            cardCycleMark({ slug: "x", cycleId: "c9" }, pending, paused)
        ).toMatchObject({ paused: false });
    });

    it("has no mark for a card outside every cycle", () => {
        expect(cardCycleMark({ slug: "other", cycleId: null }, pending)).toBe(
            null
        );
    });
});
