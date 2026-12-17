import { describe, expect, it } from "vitest";
import { cyclePauseState } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/cyclePauseState";

describe("cyclePauseState", () => {
    it("is null unless the cycle is paused", () => {
        for (const status of [
            "queued",
            "running",
            "finished",
            "stopped",
        ] as const) {
            expect(
                cyclePauseState({ status }, [{ state: "running" }])
            ).toBeNull();
        }
    });

    it("says pausing while a card still runs a stage, with how many", () => {
        expect(
            cyclePauseState({ status: "paused" }, [
                { state: "running" },
                { state: "running" },
                { state: "idle" },
            ])
        ).toEqual({ kind: "pausing", count: 2 });
    });

    it("says paused once no card runs", () => {
        expect(
            cyclePauseState({ status: "paused" }, [{ state: "idle" }])
        ).toEqual({ kind: "paused" });
    });
});
