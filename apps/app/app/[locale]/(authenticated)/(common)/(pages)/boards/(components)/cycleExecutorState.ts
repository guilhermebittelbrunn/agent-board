import {
    type BoardConfig,
    type CycleExecutorPlanEntry,
    type CycleUntil,
    cycleStageKeys,
    planCycleExecutors,
    type RequestedExecutor,
    type StageExecutorOptions,
    showsExecutorPicker,
    stageRunnersOf,
} from "@repo/kanban-contract";
import type { BoardExecutorOptionsDTO } from "@repo/sdk/src/types";

/** The cycle offers an executor when some stage it runs offers it. */
function cycleExecutorOptions(
    stageOptions: readonly StageExecutorOptions[]
): StageExecutorOptions {
    const locals = stageOptions.map((options) => options.local);
    const hasReady = locals.includes("ready");
    const hasBusy = locals.includes("busy");
    const busyOnly = hasBusy && !hasReady;
    let local: StageExecutorOptions["local"] = null;
    if (hasReady || hasBusy) {
        local = busyOnly ? "busy" : "ready";
    }
    return { local, cloud: stageOptions.some((options) => options.cloud) };
}

function stageOptionsOf(
    config: Pick<BoardConfig, "stages"> | null,
    until: CycleUntil,
    options: BoardExecutorOptionsDTO | undefined
): StageExecutorOptions[] {
    if (options === undefined || config === null) {
        return [];
    }
    return cycleStageKeys(config, until).flatMap((key) => {
        const stageOptions = options.stages[key];
        return stageOptions === undefined ? [] : [stageOptions];
    });
}

type CycleExecutorState = {
    cycleOptions: StageExecutorOptions;
    showsPicker: boolean;
    effectiveRequested: RequestedExecutor;
    plan: CycleExecutorPlanEntry[];
    usesRunner: boolean;
};

/** What the new-cycle form offers and shows: the picker, the choice that really goes out and where each stage runs. */
export function cycleExecutorState(input: {
    config: Pick<BoardConfig, "stages" | "specAuthoring"> | null;
    until: CycleUntil;
    requested: RequestedExecutor;
    options: BoardExecutorOptionsDTO | undefined;
}): CycleExecutorState {
    const { config, until, options } = input;
    const cycleOptions = cycleExecutorOptions(
        stageOptionsOf(config, until, options)
    );
    const showsPicker =
        options !== undefined && showsExecutorPicker(cycleOptions);
    const effectiveRequested = showsPicker ? input.requested : "auto";
    const plan =
        config === null
            ? []
            : planCycleExecutors({
                  stages: cycleStageKeys(config, until).map((key) => ({
                      key,
                      runners: stageRunnersOf(config, key)?.runners ?? [],
                  })),
                  requested: effectiveRequested,
                  hasCloudTask: (key) => options?.stages[key]?.cloud ?? false,
              });
    return {
        cycleOptions,
        showsPicker,
        effectiveRequested,
        plan,
        usesRunner: plan.some((entry) => entry.executor !== "cloud"),
    };
}
