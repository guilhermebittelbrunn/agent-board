import {
    canRunWork,
    compareRunnerQueue,
    isAutomaticResume,
    RUN_HEARTBEAT_LOST_MS,
    RUN_RESUME_RUNNER_WAIT_MS,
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

/**
 * Until when only the runner that kept the session may take the run: `null` for any runner,
 * `Infinity` for a continuation a person asked for.
 */
export function pinnedUntil(
    run: Pick<RunRecord, "startedAt" | "notBefore" | "continuation">
): number | null {
    if (run.continuation === null) {
        return null;
    }
    return isAutomaticResume(run.continuation.reason)
        ? waitsUntil(run) + RUN_RESUME_RUNNER_WAIT_MS
        : Number.POSITIVE_INFINITY;
}

const isOpenTo = (run: RunRecord, runnerId: string, now: Date): boolean => {
    const pinned = pinnedUntil(run);
    return (
        pinned === null ||
        run.continuation?.runnerId === runnerId ||
        pinned <= now.getTime()
    );
};

/** A resumed run is only unclaimed once any runner could have taken it. */
const claimGraceFrom = (run: RunRecord): number => {
    const pinned = pinnedUntil(run);
    return pinned === null || pinned === Number.POSITIVE_INFINITY
        ? waitsUntil(run)
        : pinned;
};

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
 * The first local run in its owner's queue order that this runner may take: started, unclaimed,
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
            isOpenTo(run, runner.id, now) &&
            canRunWork(runner, run) &&
            waitsUntil(run) <= now.getTime() &&
            run.deadlineAt !== null
    );
    claimable.sort(compareRunnerQueue);
    return claimable[0] ?? null;
}

type RunnerLoad = Pick<
    RunnerRecord,
    "lastSeenAt" | "deletedAt" | "health" | "kinds" | "currentRunIds" | "slots"
>;

const isFull = (runner: Pick<RunnerRecord, "currentRunIds" | "slots">) =>
    runner.currentRunIds.length >= runner.slots;

function everyCapable<T extends RunnerLoad>(
    runners: T[],
    run: Pick<RunRecord, "kind" | "workBase">,
    now: Date,
    matches: (runner: T) => boolean
): boolean {
    const capable = runners.filter(
        (runner) => isRunnerAvailable(runner, now) && canRunWork(runner, run)
    );
    return capable.length > 0 && capable.every(matches);
}

/** Every available runner of the person that knows `kind` is running as many stages as it has slots. */
export function runnersAllBusy(
    runners: RunnerLoad[],
    kind: RunRecord["kind"],
    now: Date,
    workBase?: string | null
): boolean {
    return everyCapable(runners, { kind, workBase }, now, isFull);
}

/**
 * No available runner has had a free slot for the whole claim grace. A slot that has just opened
 * still counts as waiting: its runner only takes the next run on its next poll.
 */
export function runnersKeepQueueWaiting(
    runners: (RunnerLoad & Pick<RunnerRecord, "slotFreedAt">)[],
    kind: RunRecord["kind"],
    now: Date,
    workBase?: string | null
): boolean {
    return everyCapable(
        runners,
        { kind, workBase },
        now,
        (runner) =>
            isFull(runner) ||
            (runner.slotFreedAt !== null &&
                now.getTime() - Date.parse(runner.slotFreedAt) <
                    RUNNER_CLAIM_GRACE_MS)
    );
}

/**
 * Local runs nobody claimed in time. A run whose owner's runners are all full, or have only just
 * opened a slot, waits instead: the claim hands it over when one of them polls.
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
            // A run of a cycle waits for its creator's runner with no time limit.
            run.kind !== "cycle" &&
            run.startedAt !== null &&
            now.getTime() - claimGraceFrom(run) >= RUNNER_CLAIM_GRACE_MS &&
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
