import { describe, expect, it } from "vitest";
import {
    ACTIVE_CYCLE_REFETCH_MS,
    activeCycleRefetchOnFocus,
} from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/cycleRefetch";
import {
    ACTIVE_RUN_REFETCH_MS,
    activeRunRefetchInterval,
    activeRunRefetchOnFocus,
    countRuns,
    hasActiveRun,
} from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/hasActiveRun";

describe("hasActiveRun", () => {
    it("polls only while a card is queued or running", () => {
        expect(hasActiveRun(undefined)).toBe(false);
        expect(hasActiveRun([{ state: "idle" }, { state: "failed" }])).toBe(
            false
        );
        expect(hasActiveRun([{ state: "idle" }, { state: "queued" }])).toBe(
            true
        );
        expect(hasActiveRun({ state: "running" })).toBe(true);
        expect(hasActiveRun({ state: "waiting_input" })).toBe(false);

        expect(activeRunRefetchInterval([{ state: "running" }])).toBe(
            ACTIVE_RUN_REFETCH_MS
        );
        expect(activeRunRefetchInterval([{ state: "idle" }])).toBe(false);
    });

    it("counts running and queued cards for the board summary", () => {
        expect(
            countRuns([
                { state: "running" },
                { state: "running" },
                { state: "queued" },
                { state: "failed" },
            ])
        ).toEqual({ running: 2, queued: 1 });
    });
});

describe("polling intervals", () => {
    const FIFTEEN_SECONDS_MS = 15_000;
    it("reads the board and the card every 15 s while something runs", () => {
        expect(ACTIVE_RUN_REFETCH_MS).toBe(FIFTEEN_SECONDS_MS);
    });

    it("reads once on coming back only while something runs", () => {
        expect(activeRunRefetchOnFocus([{ state: "running" }])).toBe("always");
        expect(activeRunRefetchOnFocus([{ state: "idle" }])).toBe(false);
    });

    it("reads a live cycle every 15 s and once on coming back", () => {
        expect(ACTIVE_CYCLE_REFETCH_MS).toBe(FIFTEEN_SECONDS_MS);
        expect(activeCycleRefetchOnFocus({ status: "running" })).toBe("always");
        expect(activeCycleRefetchOnFocus({ status: "finished" })).toBe(false);
    });
});
