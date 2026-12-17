import type { BoardConfig, RunnerKind } from "./boardConfig";
import { chooseStageExecutor } from "./credential";
import { type CycleUntil, cycleHoldStageKey } from "./cycle";
import type { RequestedExecutor } from "./requestedExecutor";
import type { RunTrigger } from "./run";

export type LocalOptionState = "ready" | "busy";

/** What one stage offers one person now; `null` hides the option. */
export type StageExecutorOptions = {
    local: LocalOptionState | null;
    cloud: boolean;
};

export function stageExecutorOptions(input: {
    stageRunners: readonly RunnerKind[];
    hasOnlineRunner: boolean;
    runnersBusy: boolean;
    hasCloudTask: boolean;
    emulated: boolean;
}): StageExecutorOptions {
    const serves = (requested: RequestedExecutor) =>
        chooseStageExecutor({ ...input, requested }).ok;
    const busy = input.hasOnlineRunner && input.runnersBusy;
    const local: LocalOptionState = busy ? "busy" : "ready";
    return { local: serves("local") ? local : null, cloud: serves("cloud") };
}

export const showsExecutorPicker = (options: StageExecutorOptions): boolean =>
    options.local !== null && options.cloud;

/** The triggers that go on the same stage for the same person: they keep the choice. */
export const EXECUTOR_INHERITING_TRIGGERS: readonly RunTrigger[] = [
    "retry",
    "usage_limit",
];

export function inheritedExecutor(
    trigger: RunTrigger,
    previous: RequestedExecutor
): RequestedExecutor {
    return EXECUTOR_INHERITING_TRIGGERS.includes(trigger) ? previous : "auto";
}

export const CYCLE_EXECUTOR_FALLBACKS = [
    "stage_not_accepted",
    "no_cloud_task",
] as const;
export type CycleExecutorFallback = (typeof CYCLE_EXECUTOR_FALLBACKS)[number];

export type CycleExecutorPlanEntry = {
    stageKey: string;
    executor: RequestedExecutor;
    /** Why a stage runs in automatic mode although the cycle asked for another executor. */
    fallback: CycleExecutorFallback | null;
};

/** The stages a cycle can run: from the first one up to where it holds the card. */
export function cycleStageKeys(
    config: Pick<BoardConfig, "stages">,
    until: CycleUntil
): string[] {
    const keys = config.stages.map((stage) => stage.key);
    const hold = cycleHoldStageKey(config, until);
    return hold === null ? keys : keys.slice(0, keys.indexOf(hold) + 1);
}

export function planCycleExecutors(input: {
    stages: { key: string; runners: readonly RunnerKind[] }[];
    requested: RequestedExecutor;
    hasCloudTask: (stageKey: string) => boolean;
}): CycleExecutorPlanEntry[] {
    return input.stages.map(({ key, runners }) => {
        const auto = (
            fallback: CycleExecutorFallback | null
        ): CycleExecutorPlanEntry => ({
            stageKey: key,
            executor: "auto",
            fallback,
        });
        if (input.requested === "auto") {
            return auto(null);
        }
        if (!runners.includes(input.requested)) {
            return auto("stage_not_accepted");
        }
        if (input.requested === "cloud" && !input.hasCloudTask(key)) {
            return auto("no_cloud_task");
        }
        return { stageKey: key, executor: input.requested, fallback: null };
    });
}

/** The executor a cycle run asks for; a stage missing from the plan runs in automatic mode. */
export const plannedExecutor = (
    plan: readonly CycleExecutorPlanEntry[],
    stageKey: string
): RequestedExecutor =>
    plan.find((entry) => entry.stageKey === stageKey)?.executor ?? "auto";
