import { isEmulated } from "@repo/auth/emulator";
import {
    chooseStageExecutor,
    type RequestedExecutor,
    type RunnerKind,
    type StageExecutorChoice,
    type StageExecutorKind,
} from "@repo/kanban-contract";

const ANY_RUNNER: readonly RunnerKind[] = ["local", "cloud"];

/**
 * Who runs a stage a person triggers: their own local runner when one is online and the
 * stage accepts it. Then the fake executor, which only exists against the emulator,
 * like the sample GitHub client: an emulated process talks to a `demo-*` project with no
 * real user. No variable turns it on, so it cannot run in production by mistake. Last, the
 * cloud, when they registered a scheduled task for the stage.
 */
export function chooseStageExecutorMode(input: {
    hasOnlineRunner: boolean;
    hasOutdatedRunner?: boolean;
    hasCloudTask?: boolean;
    stageRunners?: readonly RunnerKind[];
    requested?: RequestedExecutor;
}): StageExecutorChoice {
    return chooseStageExecutor({
        stageRunners: input.stageRunners ?? ANY_RUNNER,
        hasOnlineRunner: input.hasOnlineRunner,
        hasOutdatedRunner: input.hasOutdatedRunner,
        hasCloudTask: input.hasCloudTask ?? false,
        emulated: isEmulated(),
        requested: input.requested,
    });
}

/** The executor of a stage that accepts every runner, as the board views ask about it. */
export function resolveStageExecutorMode(input: {
    hasOnlineRunner: boolean;
    hasCloudTask?: boolean;
}): StageExecutorKind | null {
    const choice = chooseStageExecutorMode(input);
    return choice.ok ? choice.executor : null;
}
