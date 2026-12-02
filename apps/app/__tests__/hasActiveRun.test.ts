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
    resolveActiveRunRefetchMs,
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
    const ONE_SECOND_MS = 1000;

    it("polls at the configured interval only on the emulator", () => {
        expect(resolveActiveRunRefetchMs("1000", true)).toBe(ONE_SECOND_MS);
        expect(resolveActiveRunRefetchMs("1000", false)).toBe(
            FIFTEEN_SECONDS_MS
        );
        expect(resolveActiveRunRefetchMs(undefined, true)).toBe(
            FIFTEEN_SECONDS_MS
        );
    });

    it.each(["", "abc", "0", "-5", "200", "1500.5"])(
        "keeps 15 s on the emulator for %j",
        (raw) => {
            expect(resolveActiveRunRefetchMs(raw, true)).toBe(
                FIFTEEN_SECONDS_MS
            );
        }
    );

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
