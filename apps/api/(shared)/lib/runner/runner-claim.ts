import {
    RUN_HEARTBEAT_LOST_MS,
    RUNNER_CLAIM_GRACE_MS,
    RUNNER_ONLINE_WINDOW_MS,
    runnerHealthBlocksWork,
} from "@repo/kanban-contract";
import type { RunRecord } from "@/(shared)/mappers/run.mapper";
import type { RunnerRecord } from "@/(shared)/mappers/runner.mapper";

export function isRunnerOnline(
    runner: Pick<RunnerRecord, "lastSeenAt" | "deletedAt">,
    now: Date
): boolean {
    return (
        runner.deletedAt === null &&
        now.getTime() - Date.parse(runner.lastSeenAt) <= RUNNER_ONLINE_WINDOW_MS
    );
}

/** Online and able to run a stage: a runner without a Claude Code login is left out. */
export function isRunnerAvailable(
    runner: Pick<RunnerRecord, "lastSeenAt" | "deletedAt" | "health">,
    now: Date
): boolean {
    return (
        isRunnerOnline(runner, now) &&
        !runnerHealthBlocksWork(runner.health, now)
    );
}

/** Before its retry time a run is not claimed, and the claim grace only counts from then. */
const waitsUntil = (run: Pick<RunRecord, "startedAt" | "notBefore">): number =>
    Math.max(
        run.startedAt === null ? 0 : Date.parse(run.startedAt),
        run.notBefore === null ? 0 : Date.parse(run.notBefore)
    );

/** The hold still in force on this runner, if any. */
export function activeUsageHold(
    runner: Pick<RunnerRecord, "usageLimitedUntil">,
    now: Date
): Date | null {
    if (runner.usageLimitedUntil === null) {
        return null;
    }
    const until = Date.parse(runner.usageLimitedUntil);
    return until > now.getTime() ? new Date(until) : null;
}

/**
 * A run that would start before the hold ends starts when it ends instead, and keeps its whole
 * stage time: the deadline moves by the same amount. `null` when it already waits past the hold.
 */
export function deferForUsageHold(
    run: Pick<RunRecord, "startedAt" | "notBefore" | "deadlineAt">,
    hold: Date
): { notBefore: Date; deadlineAt: Date } | null {
    const waitsFrom = waitsUntil(run);
    if (run.deadlineAt === null || waitsFrom >= hold.getTime()) {
        return null;
    }
    return {
        notBefore: hold,
        deadlineAt: new Date(
            Date.parse(run.deadlineAt) + hold.getTime() - waitsFrom
        ),
    };
}

/**
 * The oldest local run this runner may take: started, unclaimed, still inside its deadline,
 * past its retry time, of a kind the runner knows, and triggered by the person who registered
 * the runner. A subscription is for its owner's own use, so a runner never runs what someone
 * else triggered.
 */
export function pickClaimable(
    runs: RunRecord[],
    runner: Pick<RunnerRecord, "id" | "userId" | "kinds">,
    now: Date
): RunRecord | null {
    const claimable = runs.filter(
        (run) =>
            run.active &&
            run.status === "running" &&
            run.executor === "local" &&
            run.runnerId === null &&
            run.triggeredBy.userId === runner.userId &&
            (run.continuation === null ||
                run.continuation.runnerId === runner.id) &&
            runner.kinds.includes(run.kind) &&
            waitsUntil(run) <= now.getTime() &&
            run.deadlineAt !== null &&
            Date.parse(run.deadlineAt) > now.getTime()
    );
    claimable.sort((left, right) =>
        (left.startedAt ?? left.queuedAt).localeCompare(
            right.startedAt ?? right.queuedAt
        )
    );
    return claimable[0] ?? null;
}

/** Every available runner of the person that knows `kind` is running as many stages as it has slots. */
export function runnersAllBusy(
    runners: Pick<
        RunnerRecord,
        | "lastSeenAt"
        | "deletedAt"
        | "health"
        | "kinds"
        | "currentRunIds"
        | "slots"
    >[],
    kind: RunRecord["kind"],
    now: Date
): boolean {
    const capable = runners.filter(
        (runner) =>
            isRunnerAvailable(runner, now) && runner.kinds.includes(kind)
    );
    return (
        capable.length > 0 &&
        capable.every((runner) => runner.currentRunIds.length >= runner.slots)
    );
}

/**
 * Local runs nobody claimed in time. A run whose owner's runners are all online and full waits
 * for a slot instead: the claim hands it over when one of them finishes.
 */
export function findUnclaimed(
    runs: RunRecord[],
    now: Date,
    waitsForSlot: (run: RunRecord) => boolean = () => false
): RunRecord[] {
    return runs.filter(
        (run) =>
            run.active &&
            run.status === "running" &&
            run.executor === "local" &&
            run.runnerId === null &&
            run.startedAt !== null &&
            now.getTime() - waitsUntil(run) >= RUNNER_CLAIM_GRACE_MS &&
            !waitsForSlot(run)
    );
}

/** A run claimed after waiting keeps its whole stage time, counted from the claim. */
export function claimDeadline(
    run: Pick<RunRecord, "startedAt" | "notBefore"> & { deadlineAt: string },
    now: Date
): Date {
    const waited = Math.max(0, now.getTime() - waitsUntil(run));
    return new Date(Date.parse(run.deadlineAt) + waited);
}

/**
 * Claimed local runs whose runner stopped sending heartbeats: the machine slept or the process
 * died. The runner only starts the heartbeat once the agent session is up, after cloning and
 * installing dependencies, which can take longer than the window; so a run counts as lost only
 * after its first heartbeat, and the stage deadline covers a runner that dies before it.
 */
export function findLost(runs: RunRecord[], now: Date): RunRecord[] {
    return runs.filter(
        (run) =>
            run.active &&
            run.status === "running" &&
            run.executor === "local" &&
            run.runnerId !== null &&
            run.lastHeartbeatAt !== null &&
            now.getTime() - Date.parse(run.lastHeartbeatAt) >
                RUN_HEARTBEAT_LOST_MS
    );
}
