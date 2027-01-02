import { isEmulated } from "@repo/auth/emulator";
import {
    type BoardConfig,
    canRunWork,
    isAutomaticResume,
    type RequestedExecutor,
    type RunnerKind,
    SPEC_STAGE_KEY,
    type StageExecutorChoice,
    type StageExecutorKind,
    stageExecutorOptions,
    stageRunnersOf,
} from "@repo/kanban-contract";
import type { BoardExecutorOptionsDTO } from "@repo/sdk/src/types";
import {
    isRunnerAvailable,
    runnersAllBusy,
    runnersKeepQueueWaiting,
} from "@/(shared)/lib/runner/runner-claim";
import type { RunRecord } from "@/(shared)/mappers/run.mapper";
import { credentialRepository } from "@/(shared)/repositories/credential.repository";
import { runnerRepository } from "@/(shared)/repositories/runner.repository";
import { cloudSettings } from "./cloud-config";
import { chooseStageExecutorMode } from "./executor-mode";

type StageRunners = { runners: readonly RunnerKind[] };
type CloudScope = {
    boardId: string;
    stageKey: string;
    requested?: RequestedExecutor;
};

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
 * one of their scheduled tasks when `scope` names the stage and either asks for the cloud or, in
 * automatic mode, no local runner serves it.
 */
export async function chooseExecutorFor(
    userId: string,
    now = new Date(),
    stage?: StageRunners,
    scope?: CloudScope
): Promise<StageExecutorChoice> {
    const requested = scope?.requested ?? "auto";
    const online = await hasOnlineRunner(userId, now);
    const localServes = online && (stage?.runners.includes("local") ?? true);
    const readsCloud =
        requested === "cloud" || (requested === "auto" && !localServes);
    const hasCloudTask =
        scope !== undefined && readsCloud
            ? (await cloudStagesOf(scope.boardId, userId)).has(scope.stageKey)
            : false;
    return chooseStageExecutorMode({
        hasOnlineRunner: online,
        hasCloudTask,
        stageRunners: stage?.runners,
        requested,
    });
}

/** What the person has now: online runners, their slots and the stages with a scheduled task. */
export async function executorContextFor(
    userId: string,
    boardId: string,
    now: Date
): Promise<{
    runners: Awaited<ReturnType<typeof runnerRepository.listByUser>>;
    hasOnlineRunner: boolean;
    onlineSlots: number;
    cloudStages: Set<string>;
}> {
    const runners = await runnerRepository.listByUser(userId);
    const available = runners.filter((runner) =>
        isRunnerAvailable(runner, now)
    );
    return {
        runners,
        hasOnlineRunner: available.length > 0,
        onlineSlots: available.reduce(
            (total, runner) => total + runner.slots,
            0
        ),
        cloudStages: await cloudStagesOf(boardId, userId),
    };
}

/** The options of every stage, the spec stage and a discovery for one person: one read of runners, one of tasks. */
export async function executorOptionsFor(
    userId: string,
    board: {
        id: string;
        config: Pick<BoardConfig, "stages" | "specAuthoring">;
    },
    now: Date
): Promise<BoardExecutorOptionsDTO> {
    const context = await executorContextFor(userId, board.id, now);
    const emulated = isEmulated();
    const optionsOf = (
        stageKey: string,
        kind: "card" | "discovery",
        stageRunners: readonly RunnerKind[]
    ) => {
        const capable = context.runners.filter(
            (runner) =>
                isRunnerAvailable(runner, now) &&
                (kind === "card" || runner.kinds.includes(kind))
        );
        return stageExecutorOptions({
            stageRunners,
            hasOnlineRunner: capable.length > 0,
            runnersBusy: runnersAllBusy(context.runners, kind, now),
            hasCloudTask: context.cloudStages.has(stageKey),
            emulated,
        });
    };
    const keys = [
        ...board.config.stages.map((stage) => stage.key),
        SPEC_STAGE_KEY,
    ];
    return {
        stages: Object.fromEntries(
            keys.map((key) => [
                key,
                optionsOf(
                    key,
                    "card",
                    stageRunnersOf(board.config, key)?.runners ?? []
                ),
            ])
        ),
        discovery: optionsOf(
            SPEC_STAGE_KEY,
            "discovery",
            board.config.specAuthoring.runners
        ),
    };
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
 * The scheduled tasks of a person are read once too, and only for a person with a run that asked
 * for the cloud or, in automatic mode, that no online runner can take. A runner without a Claude
 * login does not count, and the run ends as without a runner.
 */
export async function executorsForRuns(
    runs: (Pick<
        RunRecord,
        "id" | "kind" | "stageKey" | "triggeredBy" | "requestedExecutor"
    > &
        Partial<Pick<RunRecord, "continuation" | "workBase">>)[],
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
                (run.requestedExecutor === "cloud" ||
                    (run.requestedExecutor === "auto" &&
                        !(onlineByUser.get(userId) ?? []).some((runner) =>
                            canRunWork(runner, run)
                        )))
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
            // The session waits on its runner even while it is offline; the claim releases it later.
            if (
                run.continuation &&
                isAutomaticResume(run.continuation.reason)
            ) {
                return [run.id, { ok: true, executor: "local" }];
            }
            const runners = onlineByUser.get(run.triggeredBy.userId) ?? [];
            const capable = runners.some((runner) => canRunWork(runner, run));
            const hasCloudTask =
                cloudByUser.get(run.triggeredBy.userId)?.has(run.stageKey) ??
                false;
            return [
                run.id,
                chooseStageExecutorMode({
                    hasOnlineRunner: capable,
                    hasOutdatedRunner: runners.length > 0 && !capable,
                    hasCloudTask,
                    stageRunners: stageRunnersOf(config, run.stageKey)?.runners,
                    requested: run.requestedExecutor,
                }),
            ];
        })
    );
}

/**
 * `userId:kind` of the late runs whose owner's online runners are full or just opened a slot, and
 * `runner:<id>` of each available runner, which a continuation waits for.
 */
export async function ownersWaitingForSlot(
    late: Pick<RunRecord, "kind" | "triggeredBy" | "workBase">[],
    now: Date
): Promise<Set<string>> {
    const busy = new Set<string>();
    for (const userId of new Set(late.map((run) => run.triggeredBy.userId))) {
        const runners = await runnerRepository.listByUser(userId);
        for (const runner of runners) {
            if (isRunnerAvailable(runner, now)) {
                busy.add(`runner:${runner.id}`);
            }
        }
        const kinds = new Set(
            late
                .filter((run) => run.triggeredBy.userId === userId)
                .map((run) => run.kind)
        );
        for (const kind of kinds) {
            const workBase = late.find(
                (run) =>
                    run.triggeredBy.userId === userId &&
                    run.kind === kind &&
                    run.workBase
            )?.workBase;
            if (runnersKeepQueueWaiting(runners, kind, now, workBase)) {
                busy.add(`${userId}:${kind}`);
            }
        }
    }
    return busy;
}
