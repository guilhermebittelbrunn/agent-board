/** biome-ignore-all lint/style/noMagicNumbers: durations and instants are the fixtures of these cases; naming each one would hide what the case proves. */
import { describe, expect, it } from "vitest";
import { type BoardConfig, parseBoardConfig } from "../src/boardConfig";
import {
    type CycleForecastItem,
    computeStageEstimates,
    cycleForecast,
    percentileNearestRank,
    type StageDurationEstimate,
    type StageEstimateRun,
    stageEstimateOf,
} from "../src/stageEstimate";

const MIN = 60_000;
const NOW = new Date("2026-12-20T12:00:00.000Z");

function minutesRun(
    minutes: number,
    overrides: Partial<StageEstimateRun> = {},
    finishedMinute = minutes
): StageEstimateRun {
    const finished = new Date(NOW.getTime() - finishedMinute * 1000);
    return {
        kind: "card",
        stageKey: "analyze",
        trigger: "drag",
        outcome: "success",
        claimedAt: null,
        startedAt: new Date(finished.getTime() - minutes * MIN).toISOString(),
        finishedAt: finished.toISOString(),
        ...overrides,
    };
}

const runsOf = (minutes: number[]) => minutes.map((m) => minutesRun(m));
const analyzeOf = (runs: StageEstimateRun[]) =>
    computeStageEstimates({ now: NOW, stageKeys: ["analyze"], runs }).stages[0];

describe("percentileNearestRank", () => {
    it("returns the only value for n = 1", () => {
        expect(percentileNearestRank([7], 50)).toBe(7);
        expect(percentileNearestRank([7], 80)).toBe(7);
    });

    it("uses ceil(p/100 * n) as the rank", () => {
        const five = [1, 2, 3, 4, 5];
        expect(percentileNearestRank(five, 50)).toBe(3);
        expect(percentileNearestRank(five, 80)).toBe(4);
        const twenty = Array.from({ length: 20 }, (_, i) => i + 1);
        expect(percentileNearestRank(twenty, 50)).toBe(10);
        expect(percentileNearestRank(twenty, 80)).toBe(16);
    });
});

describe("computeStageEstimates", () => {
    it("takes the median and p80 of five samples", () => {
        expect(analyzeOf(runsOf([50, 25, 35, 30, 32]))).toEqual({
            stageKey: "analyze",
            samples: 5,
            medianMs: 32 * MIN,
            p80Ms: 35 * MIN,
        });
    });

    it("returns null below five samples", () => {
        expect(analyzeOf(runsOf([10, 20, 30, 40]))).toEqual({
            stageKey: "analyze",
            samples: 4,
            medianMs: null,
            p80Ms: null,
        });
    });

    it("keeps the 20 most recent by finishedAt, whatever the input order", () => {
        const recent = Array.from({ length: 20 }, (_, i) =>
            minutesRun(10, {}, i + 1)
        );
        const old = Array.from({ length: 10 }, (_, i) =>
            minutesRun(100, {}, 1000 + i)
        );
        const estimate = analyzeOf([...old, ...recent].reverse());

        expect(estimate.samples).toBe(20);
        expect(estimate.medianMs).toBe(10 * MIN);
        expect(estimate.p80Ms).toBe(10 * MIN);
    });

    it("leaves out runs that do not measure the stage", () => {
        const valid = runsOf([10, 10, 10, 10, 10]);
        const noise: StageEstimateRun[] = [
            minutesRun(99, { outcome: "failed" }),
            minutesRun(99, { outcome: "needs_rework" }),
            minutesRun(99, { outcome: null }),
            minutesRun(99, { trigger: "pr_comment" }),
            minutesRun(99, { trigger: "pr_checks" }),
            minutesRun(99, { trigger: "pr_conflict" }),
            minutesRun(99, { trigger: "continue" }),
            minutesRun(99, { trigger: "discard" }),
            minutesRun(99, { kind: "discovery" }),
            minutesRun(99, { finishedAt: null }),
            minutesRun(99, { startedAt: null }),
            minutesRun(99, { stageKey: "removed" }),
        ];

        expect(analyzeOf([...valid, ...noise])).toEqual({
            stageKey: "analyze",
            samples: 5,
            medianMs: 10 * MIN,
            p80Ms: 10 * MIN,
        });
    });

    it("counts retry, rerun, answer and cycle runs", () => {
        const runs = (
            ["retry", "rerun", "answer", "cycle", "drag"] as const
        ).map((trigger) => minutesRun(10, { trigger }));
        expect(analyzeOf(runs).samples).toBe(5);
    });

    it("lists stages in board order, empty ones with zero samples", () => {
        const result = computeStageEstimates({
            now: NOW,
            stageKeys: ["analyze", "develop"],
            runs: runsOf([10, 10, 10, 10, 10]),
        });

        expect(result.computedAt).toBe(NOW.toISOString());
        expect(result.stages.map((stage) => stage.stageKey)).toEqual([
            "analyze",
            "develop",
        ]);
        expect(result.stages[1]).toEqual({
            stageKey: "develop",
            samples: 0,
            medianMs: null,
            p80Ms: null,
        });
    });
});

describe("stageEstimateOf", () => {
    it("returns null without estimates or below the minimum", () => {
        const stages: StageDurationEstimate[] = [
            { stageKey: "a", samples: 3, medianMs: null, p80Ms: null },
            { stageKey: "b", samples: 6, medianMs: 1, p80Ms: 2 },
        ];
        expect(stageEstimateOf(undefined, "a")).toBeNull();
        expect(stageEstimateOf({ stages }, "a")).toBeNull();
        expect(stageEstimateOf({ stages }, "zzz")).toBeNull();
        expect(stageEstimateOf({ stages }, "b")).toBe(stages[1]);
    });
});

function config(stages: unknown[]): BoardConfig {
    const result = parseBoardConfig({ version: 1, name: "board", stages });
    if (!result.success) {
        throw new Error("fixture must be valid");
    }
    return result.data;
}

const withPullRequest = config([
    { key: "analyze", column: "Análise", command: "/analyze" },
    { key: "test", column: "Testando", command: "/test" },
    { key: "pr", column: "PR", command: "/observe", pullRequest: {} },
]);
const withoutPullRequest = config([
    { key: "analyze", column: "Análise", command: "/analyze" },
    { key: "test", column: "Testando", command: "/test" },
]);

const estimate = (
    stageKey: string,
    median: number,
    p80: number
): StageDurationEstimate => ({
    stageKey,
    samples: 10,
    medianMs: median * MIN,
    p80Ms: p80 * MIN,
});
const ESTIMATES = [
    estimate("analyze", 10, 20),
    estimate("test", 5, 8),
    estimate("pr", 1, 2),
];

const pending: CycleForecastItem = { status: "pending", card: null };
const onStage = (
    stageKey: string,
    state: CycleForecastItem["card"] extends infer C
        ? C extends { state: infer S }
            ? S
            : never
        : never,
    activeRun?: { claimedAt: string | null; startedAt: string | null }
): CycleForecastItem => ({
    status: "running",
    card: { lane: "stage", stageKey, state, activeRun },
});

const forecast = (
    items: CycleForecastItem[],
    options: {
        until?: "testing" | "pull_request";
        config?: BoardConfig;
        estimates?: StageDurationEstimate[];
    } = {}
) =>
    cycleForecast({
        config: options.config ?? withPullRequest,
        until: options.until ?? "testing",
        items,
        estimates: options.estimates ?? ESTIMATES,
        now: NOW,
    });

describe("cycleForecast", () => {
    it("sums a pending item from the first stage to the one before the PR", () => {
        expect(forecast([pending])).toEqual({
            remainingMedianMs: 15 * MIN,
            remainingP80Ms: 28 * MIN,
        });
    });

    it("includes the PR stage when the cycle runs until the pull request", () => {
        expect(forecast([pending], { until: "pull_request" })).toEqual({
            remainingMedianMs: 16 * MIN,
            remainingP80Ms: 30 * MIN,
        });
    });

    it("stops at the last stage on a board without a PR stage", () => {
        expect(forecast([pending], { config: withoutPullRequest })).toEqual({
            remainingMedianMs: 15 * MIN,
            remainingP80Ms: 28 * MIN,
        });
        expect(
            forecast([pending], {
                config: withoutPullRequest,
                until: "pull_request",
            })
        ).toEqual({ remainingMedianMs: 15 * MIN, remainingP80Ms: 28 * MIN });
    });

    it("discounts the elapsed time of a running stage, floor 0", () => {
        const claimedAt = new Date(NOW.getTime() - 4 * MIN).toISOString();
        expect(
            forecast([
                onStage("analyze", "running", { claimedAt, startedAt: null }),
            ])
        ).toEqual({ remainingMedianMs: 11 * MIN, remainingP80Ms: 24 * MIN });

        const longAgo = new Date(NOW.getTime() - 60 * MIN).toISOString();
        expect(
            forecast([
                onStage("analyze", "running", {
                    claimedAt: null,
                    startedAt: longAgo,
                }),
            ])
        ).toEqual({ remainingMedianMs: 5 * MIN, remainingP80Ms: 8 * MIN });
    });

    it("sums a pending item from the first stage even when its card sits on a stage", () => {
        const card = (state: "idle" | "queued"): CycleForecastItem => ({
            status: "pending",
            card: { lane: "stage", stageKey: "test", state },
        });
        const fromStart = {
            remainingMedianMs: 15 * MIN,
            remainingP80Ms: 28 * MIN,
        };
        expect(forecast([card("idle")])).toEqual(fromStart);
        expect(forecast([card("queued")])).toEqual(fromStart);
    });

    it("counts a queued stage without a start in full", () => {
        expect(forecast([onStage("analyze", "queued")])).toEqual({
            remainingMedianMs: 15 * MIN,
            remainingP80Ms: 28 * MIN,
        });
    });

    it("counts only the following stages of an idle card", () => {
        expect(forecast([onStage("analyze", "idle")])).toEqual({
            remainingMedianMs: 5 * MIN,
            remainingP80Ms: 8 * MIN,
        });
    });

    it("adds nothing for cards done or past the last stage", () => {
        const done: CycleForecastItem = {
            status: "running",
            card: { lane: "done", stageKey: null, state: "idle" },
        };
        expect(forecast([done, onStage("pr", "idle")])).toBeNull();
        expect(forecast([done, pending])).toEqual({
            remainingMedianMs: 15 * MIN,
            remainingP80Ms: 28 * MIN,
        });
        expect(forecast([onStage("pr", "running"), pending])).toEqual({
            remainingMedianMs: 15 * MIN,
            remainingP80Ms: 28 * MIN,
        });
    });

    it("ignores items that already left the cycle", () => {
        const left = (
            ["done", "failed", "waiting_input", "skipped", "stopped"] as const
        ).map((status): CycleForecastItem => ({ status, card: null }));
        expect(forecast([...left, pending])).toEqual({
            remainingMedianMs: 15 * MIN,
            remainingP80Ms: 28 * MIN,
        });
    });

    it("sums every open item", () => {
        expect(forecast([pending, pending])).toEqual({
            remainingMedianMs: 30 * MIN,
            remainingP80Ms: 56 * MIN,
        });
    });

    it("is null when a needed stage has no estimate", () => {
        const missing = [
            estimate("analyze", 10, 20),
            { stageKey: "test", samples: 4, medianMs: null, p80Ms: null },
            estimate("pr", 1, 2),
        ];
        expect(forecast([pending], { estimates: missing })).toBeNull();
        expect(
            forecast([onStage("analyze", "idle")], { estimates: missing })
        ).toBeNull();
    });

    it("is null when no item is open", () => {
        expect(forecast([])).toBeNull();
        expect(forecast([{ status: "done", card: null }])).toBeNull();
    });
});
