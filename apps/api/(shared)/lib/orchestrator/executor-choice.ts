import {
    type BoardConfig,
    type RunnerKind,
    type StageExecutorChoice,
    type StageExecutorKind,
    stageRunnersOf,
} from "@repo/kanban-contract";
import { isRunnerAvailable } from "@/(shared)/lib/runner/runner-claim";
import type { RunRecord } from "@/(shared)/mappers/run.mapper";
import { credentialRepository } from "@/(shared)/repositories/credential.repository";
import { runnerRepository } from "@/(shared)/repositories/runner.repository";
import { cloudSettings } from "./cloud-config";
import { chooseStageExecutorMode } from "./executor-mode";

type StageRunners = { runners: readonly RunnerKind[] };
type CloudScope = { boardId: string; stageKey: string };

async function hasOnlineRunner(userId: string, now: Date): Promise<boolean> {
    const runners = await runnerRepository.listByUser(userId);
    return runners.some((runner) => isRunnerAvailable(runner, now));
}

/** The stages of the board the person registered a scheduled task for; no read when the cloud is off. */
async function cloudStagesOf(
    boardId: string,
    userId: string
): Promise<Set<string>> {
    if (cloudSettings() === null) {
        return new Set();
    }
    const credentials = await credentialRepository.listOwned(boardId, userId);
    return new Set(
        credentials
            .filter((credential) => credential.kind === "scheduled_task")
            .map((credential) => credential.stageKey)
    );
}

/**
 * The executor a stage triggered by `userId` would get now: one read of their runners, plus
 * one of their scheduled tasks when `scope` names the stage and no local runner serves it.
 */
export async function chooseExecutorFor(
    userId: string,
    now = new Date(),
    stage?: StageRunners,
    scope?: CloudScope
): Promise<StageExecutorChoice> {
    const online = await hasOnlineRunner(userId, now);
    const localServes = online && (stage?.runners.includes("local") ?? true);
    const hasCloudTask =
        scope !== undefined && !localServes
            ? (await cloudStagesOf(scope.boardId, userId)).has(scope.stageKey)
            : false;
    return chooseStageExecutorMode({
        hasOnlineRunner: online,
        hasCloudTask,
        stageRunners: stage?.runners,
    });
}

/**
 * Whether the person has an executor for a stage that accepts every runner. With `boardId`,
 * a scheduled task registered on that board counts, for the views that only decide whether the
 * run buttons show.
 */
export async function resolveExecutorFor(
    userId: string,
    now = new Date(),
    boardId?: string
): Promise<StageExecutorKind | null> {
    const online = await hasOnlineRunner(userId, now);
    const hasCloudTask =
        boardId !== undefined && !online
            ? (await cloudStagesOf(boardId, userId)).size > 0
            : false;
    const choice = chooseStageExecutorMode({
        hasOnlineRunner: online,
        hasCloudTask,
    });
    return choice.ok ? choice.executor : null;
}

/**
 * The executor each queued run gets, reading the runners of each person once. Only a runner that
 * reported the run's kind counts: a runner older than that report takes card stages only, and a
 * discovery with nothing but such runners online ends as `runner_outdated` instead of waiting.
 * The scheduled tasks of a person are read once too, and only for a person with a card run that
 * no online runner can take. A runner without a Claude login does not count, and the run ends
 * as without a runner.
 */
export async function executorsForRuns(
    runs: Pick<RunRecord, "id" | "kind" | "stageKey" | "triggeredBy">[],
    config: Pick<BoardConfig, "stages" | "specAuthoring">,
    now: Date,
    boardId: string
): Promise<Map<string, StageExecutorChoice>> {
    const people = [...new Set(runs.map((run) => run.triggeredBy.userId))];
    const online = await Promise.all(
        people.map(async (userId) =>
            (await runnerRepository.listByUser(userId)).filter((runner) =>
                isRunnerAvailable(runner, now)
            )
        )
    );
    const onlineByUser = new Map(
        people.map((userId, index) => [userId, online[index] ?? []])
    );
    const needsCloud = (userId: string): boolean =>
        runs.some(
            (run) =>
                run.triggeredBy.userId === userId &&
                run.kind === "card" &&
                !(onlineByUser.get(userId) ?? []).some((runner) =>
                    runner.kinds.includes(run.kind)
                )
        );
    const cloudPeople = people.filter(needsCloud);
    const cloudStages = await Promise.all(
        cloudPeople.map((userId) => cloudStagesOf(boardId, userId))
    );
    const cloudByUser = new Map(
        cloudPeople.map((userId, index) => [
            userId,
            cloudStages[index] ?? new Set<string>(),
        ])
    );
    return new Map(
        runs.map((run) => {
            const runners = onlineByUser.get(run.triggeredBy.userId) ?? [];
            const capable = runners.some((runner) =>
                runner.kinds.includes(run.kind)
            );
            const hasCloudTask =
                run.kind === "card" &&
                (cloudByUser.get(run.triggeredBy.userId)?.has(run.stageKey) ??
                    false);
            return [
                run.id,
                chooseStageExecutorMode({
                    hasOnlineRunner: capable,
                    hasOutdatedRunner: runners.length > 0 && !capable,
                    hasCloudTask,
                    stageRunners: stageRunnersOf(config, run.stageKey)?.runners,
                }),
            ];
        })
    );
}
