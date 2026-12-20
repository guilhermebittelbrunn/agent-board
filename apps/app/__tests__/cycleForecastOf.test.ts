/** biome-ignore-all lint/style/noMagicNumbers: durations and instants are the fixtures of these cases; naming each one would hide what the case proves. */
import type { StageDurationEstimate } from "@repo/kanban-contract";
import type { CycleDTO } from "@repo/sdk/src/types";
import { describe, expect, it } from "vitest";
import { cycleForecastOf } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/cycleForecastOf";
import { RUN_CONFIG, runCard } from "./runCardFixtures";

const MIN = 60_000;
const NOW = new Date("2026-12-20T12:00:00.000Z");

const stage = (stageKey: string, median: number): StageDurationEstimate => ({
    stageKey,
    samples: 10,
    medianMs: median * MIN,
    p80Ms: median * 2 * MIN,
});
const estimates = {
    stages: [stage("analyze", 10), stage("develop", 20), stage("review", 5)],
};

const cycle = (overrides: Partial<CycleDTO> = {}) =>
    ({
        status: "running",
        options: { until: "pull_request", concurrency: 1, onFailure: "skip" },
        items: [{ slug: "alpha", status: "pending" }],
        ...overrides,
    }) as CycleDTO;

const forecast = (
    overrides: Partial<Parameters<typeof cycleForecastOf>[0]> = {}
) =>
    cycleForecastOf({
        cycle: cycle(),
        cards: [],
        config: RUN_CONFIG,
        estimates,
        now: NOW,
        ...overrides,
    });

describe("cycleForecastOf", () => {
    it("turns the remaining median and p80 into the finish window", () => {
        expect(forecast()).toEqual({
            fromIso: new Date(NOW.getTime() + 35 * MIN).toISOString(),
            toIso: new Date(NOW.getTime() + 70 * MIN).toISOString(),
        });
    });

    it("matches each item to its card by slug", () => {
        const card = runCard("alpha", { stageKey: "develop", state: "idle" });
        const running = cycle({
            items: [{ slug: "alpha", status: "running" }] as CycleDTO["items"],
        });

        expect(forecast({ cycle: running, cards: [card] })).toEqual({
            fromIso: new Date(NOW.getTime() + 5 * MIN).toISOString(),
            toIso: new Date(NOW.getTime() + 10 * MIN).toISOString(),
        });
    });

    it.each(["queued", "paused", "finished", "stopped"] as const)(
        "is null with the cycle %s",
        (status) => {
            expect(forecast({ cycle: cycle({ status }) })).toBeNull();
        }
    );

    it("is null without estimates or when a stage still needed has none", () => {
        expect(forecast({ estimates: undefined })).toBeNull();
        expect(
            forecast({ estimates: { stages: [stage("analyze", 10)] } })
        ).toBeNull();
    });
});
