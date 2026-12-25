import { type BoardConfig, findPullRequestStage } from "./boardConfig";
import type { CardLane } from "./boardLanes";
import type { CardState, StageOutcome } from "./cardState";
import {
    type CycleItemStatus,
    type CycleUntil,
    cycleHoldStageKey,
} from "./cycle";
import {
    type CardActiveRun,
    type RunKind,
    type RunTrigger,
    runDurationMs,
} from "./run";

export const STAGE_ESTIMATE_WINDOW = 20;
export const STAGE_ESTIMATE_MIN_SAMPLES = 5;
const MEDIAN = 50;
const P80 = 80;
const PERCENT = 100;

/** Runs of another command on the stage, or the tail of a session that hit its turn limit. */
const NOT_A_STAGE_RUN: ReadonlySet<RunTrigger> = new Set([
    "pr_comment",
    "pr_conflict",
    "pr_checks",
    "continue",
    "discard",
]);

export type StageEstimateRun = {
    kind: RunKind;
    stageKey: string;
    trigger: RunTrigger;
    outcome: StageOutcome | null;
    claimedAt: string | null;
    startedAt: string | null;
    finishedAt: string | null;
    /** A resumed session is only the tail of the stage. */
    resumed?: boolean;
};

export type StageDurationEstimate = {
    stageKey: string;
    /** Successful runs used, at most `STAGE_ESTIMATE_WINDOW`. */
    samples: number;
    /** `null` below `STAGE_ESTIMATE_MIN_SAMPLES`. */
    medianMs: number | null;
    p80Ms: number | null;
};

export type StageEstimates = {
    computedAt: string;
    stages: StageDurationEstimate[];
};

/** Nearest-rank percentile of ascending values: always one of the values. */
export function percentileNearestRank(
    sorted: readonly number[],
    percentile: number
): number {
    const rank = Math.max(1, Math.ceil((percentile / PERCENT) * sorted.length));
    return sorted[rank - 1] ?? 0;
}

function isStageSample(run: StageEstimateRun): boolean {
    return (
        run.kind === "card" &&
        run.outcome === "success" &&
        run.resumed !== true &&
        !NOT_A_STAGE_RUN.has(run.trigger) &&
        runDurationMs(run) !== null
    );
}

export function computeStageEstimates(input: {
    now: Date;
    stageKeys: readonly string[];
    runs: readonly StageEstimateRun[];
}): StageEstimates {
    const byStage = new Map<string, StageEstimateRun[]>(
        input.stageKeys.map((key) => [key, []])
    );
    for (const run of input.runs) {
        if (isStageSample(run)) {
            byStage.get(run.stageKey)?.push(run);
        }
    }

    const stages = input.stageKeys.map((stageKey): StageDurationEstimate => {
        const recent = (byStage.get(stageKey) ?? [])
            .sort(
                (a, b) =>
                    Date.parse(b.finishedAt ?? "") -
                    Date.parse(a.finishedAt ?? "")
            )
            .slice(0, STAGE_ESTIMATE_WINDOW);
        const samples = recent.length;
        if (samples < STAGE_ESTIMATE_MIN_SAMPLES) {
            return { stageKey, samples, medianMs: null, p80Ms: null };
        }
        const durations = recent
            .map((run) => runDurationMs(run) ?? 0)
            .sort((a, b) => a - b);
        return {
            stageKey,
            samples,
            medianMs: percentileNearestRank(durations, MEDIAN),
            p80Ms: percentileNearestRank(durations, P80),
        };
    });

    return { computedAt: input.now.toISOString(), stages };
}

export function stageEstimateOf(
    estimates: Pick<StageEstimates, "stages"> | undefined,
    stageKey: string
): StageDurationEstimate | null {
    const found = estimates?.stages.find(
        (stage) => stage.stageKey === stageKey
    );
    return found && found.medianMs !== null ? found : null;
}

export type CycleForecastItem = {
    status: CycleItemStatus;
    card: {
        lane: CardLane;
        stageKey: string | null;
        state: CardState;
        activeRun?: Pick<CardActiveRun, "claimedAt" | "startedAt"> | null;
    } | null;
};

export type CycleForecast = {
    remainingMedianMs: number;
    remainingP80Ms: number;
};

function lastCycleStageIndex(
    config: Pick<BoardConfig, "stages">,
    until: CycleUntil
): number {
    const lastIndex = config.stages.length - 1;
    const keyOf = (key: string | undefined) =>
        config.stages.findIndex((stage) => stage.key === key);
    if (until === "testing") {
        const holdKey = cycleHoldStageKey(config, until);
        return holdKey === null ? -1 : keyOf(holdKey);
    }
    const pullRequest = findPullRequestStage(config);
    return pullRequest === undefined ? lastIndex : keyOf(pullRequest.key);
}

/** First stage an open item still has to run, and the one it is on now (-1 when none); `null` when it adds nothing. */
function remainingStages(
    item: CycleForecastItem,
    keys: readonly string[]
): { first: number; runningIndex: number } | null {
    if (item.status !== "pending" && item.status !== "running") {
        return null;
    }
    const card = item.card;
    if (card?.lane === "done") {
        return null;
    }
    // The cycle starts a pending item from the first stage, wherever its card sits now.
    if (
        item.status === "pending" ||
        card === null ||
        card.lane !== "stage" ||
        card.stageKey === null
    ) {
        return { first: 0, runningIndex: -1 };
    }
    const cardIndex = keys.indexOf(card.stageKey);
    if (cardIndex === -1) {
        return null;
    }
    return card.state === "idle"
        ? { first: cardIndex + 1, runningIndex: -1 }
        : { first: cardIndex, runningIndex: cardIndex };
}

/** Sequential sum of the stages each open item still runs; `null` when one of them has no estimate. */
export function cycleForecast(input: {
    config: Pick<BoardConfig, "stages">;
    until: CycleUntil;
    items: readonly CycleForecastItem[];
    estimates: readonly StageDurationEstimate[];
    now: Date;
}): CycleForecast | null {
    const endIndex = lastCycleStageIndex(input.config, input.until);
    const keys = input.config.stages.map((stage) => stage.key);
    let median = 0;
    let p80 = 0;
    let stagesCounted = 0;

    for (const item of input.items) {
        const remaining = remainingStages(item, keys);
        if (remaining === null) {
            continue;
        }
        for (let index = remaining.first; index <= endIndex; index += 1) {
            const estimate = input.estimates.find(
                (stage) => stage.stageKey === keys[index]
            );
            if (
                estimate === undefined ||
                estimate.medianMs === null ||
                estimate.p80Ms === null
            ) {
                return null;
            }
            const elapsed =
                index === remaining.runningIndex
                    ? elapsedMs(item.card?.activeRun, input.now)
                    : 0;
            stagesCounted += 1;
            median += Math.max(0, estimate.medianMs - elapsed);
            p80 += Math.max(0, estimate.p80Ms - elapsed);
        }
    }

    return stagesCounted === 0
        ? null
        : { remainingMedianMs: median, remainingP80Ms: p80 };
}

function elapsedMs(
    activeRun:
        | Pick<CardActiveRun, "claimedAt" | "startedAt">
        | null
        | undefined,
    now: Date
): number {
    const start = activeRun?.claimedAt ?? activeRun?.startedAt ?? null;
    return start === null ? 0 : Math.max(0, now.getTime() - Date.parse(start));
}
