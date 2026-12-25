import { statfs } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import type { RunnerHealth, RunnerJob } from "@repo/kanban-contract";
import {
    isFirestoreQuotaExceeded,
    isUnauthorized,
    type RunnerApi,
} from "./api.ts";
import { runnerPaths } from "./config.ts";
import { blocksWork, type HealthMonitor } from "./health.ts";
import { sweepKeptWorktrees } from "./leftovers.ts";
import { type JobContext, removeWorktree, runJob, runLog } from "./run-job.ts";

/**
 * Copies of `RUNNER_POLL_MS`, `RUNNER_IDLE_POLL_MS` and `RUNNER_IDLE_AFTER_MS` from
 * `@repo/kanban-contract`, which this CLI cannot import at run time (see `config.ts`). A test
 * keeps them equal.
 */
export const POLL_MS = 30_000;
export const IDLE_POLL_MS = 120_000;
export const IDLE_AFTER_MS = 300_000;
/** Copy of `RUNNER_MAX_SLOTS` from `@repo/kanban-contract`. A test keeps them equal. */
export const MAX_SLOTS = 4;
export const DEFAULT_SLOTS = 1;
const MAX_BACKOFF_MS = IDLE_POLL_MS;
const MS_PER_SECOND = 1000;
const BLOCKED_REASON =
    "O login do Claude Code nesta máquina não é válido. Rode claude auth login, ou claude setup-token para o runner como serviço.";
export const BYTES_PER_GIB = 1_073_741_824;
/**
 * A stage installs dependencies in its worktree and the QA stage runs the emulators, two dev
 * servers and a browser: with less than this free, the disk fills up halfway through.
 */
export const MIN_FREE_DISK_GIB = 5;
export const MIN_FREE_DISK_BYTES = MIN_FREE_DISK_GIB * BYTES_PER_GIB;

export type PollOptions = Omit<
    JobContext,
    "signal" | "blockedReason" | "liveRuns"
> & {
    api: RunnerApi;
    health?: HealthMonitor;
    pollIntervalMs: number;
    /** How many stages run at once; each slot claims on its own. */
    slots?: number;
    run?: typeof runJob;
    /** Ends polling; a run in progress is stopped and reported as interrupted. */
    signal: AbortSignal;
    now?: () => number;
    sleep?: (ms: number, signal: AbortSignal) => Promise<unknown>;
    /** Below this much free space in `home`, the runner claims nothing; `0` turns the check off. */
    minFreeDiskBytes?: number;
    freeDiskBytes?: (dir: string) => Promise<number>;
};

export type PollEnd =
    | { reason: "stopped" }
    | { reason: "refused"; code: string };

const wait = (ms: number, signal: AbortSignal) =>
    sleep(ms, undefined, { signal }).catch(() => null);

/** Without work for `IDLE_AFTER_MS`, the runner polls every `IDLE_POLL_MS` until it gets some. */
export const nextIdleWait = (idleForMs: number, baseMs: number): number =>
    idleForMs >= IDLE_AFTER_MS ? Math.max(baseMs, IDLE_POLL_MS) : baseMs;

const readHealth = async (
    monitor: HealthMonitor | undefined
): Promise<RunnerHealth | null> => (await monitor?.refreshIfDue()) ?? null;

const blockedReasonOf = (
    health: RunnerHealth | null,
    at: number
): string | undefined => (blocksWork(health, at) ? BLOCKED_REASON : undefined);

export const failureBackoff = (failures: number, baseMs: number): number =>
    Math.min(MAX_BACKOFF_MS, baseMs * 2 ** failures);

export function failureMessage(error: unknown, backoffMs: number): string {
    const seconds = Math.round(backoffMs / MS_PER_SECOND);
    return isFirestoreQuotaExceeded(error)
        ? `cota do Firestore esgotada; nova tentativa em ${seconds} s`
        : `board fora do ar (${(error as Error).message}); nova tentativa em ${seconds} s`;
}

async function availableDiskBytes(dir: string): Promise<number> {
    const stats = await statfs(dir);
    return stats.bavail * stats.bsize;
}

const gib = (bytes: number) => (bytes / BYTES_PER_GIB).toFixed(1);

export const lowDiskMessage = (
    dir: string,
    freeBytes: number,
    minimumBytes: number
): string =>
    `pouco espaço em disco: ${gib(freeBytes)} GiB livres em ${dir}, abaixo de ${gib(minimumBytes)} GiB; o runner não pega trabalho até liberar espaço`;

/** Says whether there is room for a stage, logging only when that changes. */
function createDiskGuard(options: PollOptions): () => Promise<boolean> {
    const freeDiskBytes = options.freeDiskBytes ?? availableDiskBytes;
    const minimumBytes = options.minFreeDiskBytes ?? MIN_FREE_DISK_BYTES;
    let lowDisk = false;
    return async () => {
        if (minimumBytes <= 0) {
            return true;
        }
        const freeBytes = await freeDiskBytes(options.home).catch(() => null);
        if (freeBytes !== null && freeBytes < minimumBytes) {
            if (!lowDisk) {
                options.log(
                    lowDiskMessage(options.home, freeBytes, minimumBytes)
                );
            }
            lowDisk = true;
            // The sweep otherwise only runs when a job is taken, which low disk prevents.
            await sweepKeptWorktrees(
                runnerPaths(options.home),
                Date.now(),
                removeWorktree
            ).catch((error: Error) =>
                options.log(
                    `não deu para limpar as pastas vencidas: ${error.message}`
                )
            );
            return false;
        }
        if (lowDisk) {
            options.log("espaço em disco liberado; voltando a buscar trabalho");
        }
        lowDisk = false;
        return true;
    };
}

/** A card's run waits for the slot still closing the previous run on the same branch. */
const branchKey = (job: RunnerJob): string | null =>
    job.kind === "discovery"
        ? null
        : `${job.repository.owner}/${job.repository.name}#${job.branch}`;

const abortSignalPromise = (signal: AbortSignal): Promise<void> =>
    new Promise((resolve) => {
        if (signal.aborted) {
            resolve();
            return;
        }
        signal.addEventListener("abort", () => resolve(), { once: true });
    });

type SlotPool = {
    readonly size: number;
    readonly revoked: boolean;
    readonly idleSince: number;
    pending: () => Promise<unknown>[];
    start: (job: RunnerJob, blockedReason: string | undefined) => void;
};

/** The runs of this process: at most one per branch at a time, each reported apart from the others. */
function createSlotPool(options: PollOptions, now: () => number): SlotPool {
    const run = options.run ?? runJob;
    const running = new Map<string, Promise<unknown>>();
    const lastOnBranch = new Map<string, Promise<unknown>>();
    const liveRuns = new Set<string>();
    const state = { revoked: false, idleSince: now() };
    return {
        get size() {
            return running.size;
        },
        get revoked() {
            return state.revoked;
        },
        get idleSince() {
            return state.idleSince;
        },
        pending: () => [...running.values()],
        start(job, blockedReason) {
            const key = branchKey(job);
            const previous = key === null ? undefined : lastOnBranch.get(key);
            liveRuns.add(job.runId);
            const task: Promise<unknown> = (previous ?? Promise.resolve())
                .then(() => run(job, { ...options, liveRuns, blockedReason }))
                .then((result) => {
                    state.revoked ||= result.revoked;
                })
                .catch((error: Error) =>
                    options.log(`erro na etapa ${job.runId}: ${error.message}`)
                )
                .finally(() => {
                    running.delete(job.runId);
                    liveRuns.delete(job.runId);
                    if (key !== null && lastOnBranch.get(key) === task) {
                        lastOnBranch.delete(key);
                    }
                    state.idleSince = now();
                });
            running.set(job.runId, task);
            if (key !== null) {
                lastOnBranch.set(key, task);
            }
        },
    };
}

type ClaimStep =
    | { kind: "job"; job: RunnerJob }
    | { kind: "idle" }
    | { kind: "refused"; end: PollEnd }
    | { kind: "failed"; backoffMs: number };

function createClaimer(options: PollOptions): () => Promise<ClaimStep> {
    let failures = 0;
    return async () => {
        try {
            const { job } = await options.api.claim();
            failures = 0;
            return job === null ? { kind: "idle" } : { kind: "job", job };
        } catch (error) {
            if (isUnauthorized(error)) {
                return {
                    kind: "refused",
                    end: {
                        reason: "refused",
                        code: error.code ?? "RUNNER_TOKEN_INVALID",
                    },
                };
            }
            failures += 1;
            const backoffMs = failureBackoff(failures, options.pollIntervalMs);
            options.log(failureMessage(error, backoffMs));
            return { kind: "failed", backoffMs };
        }
    };
}

/** Polls the board for work, up to `slots` runs at once, until stopped or refused by the API. */
export async function pollForWork(options: PollOptions): Promise<PollEnd> {
    const now = options.now ?? Date.now;
    const pause = options.sleep ?? wait;
    const slots = options.slots ?? DEFAULT_SLOTS;
    const hasDiskSpace = createDiskGuard(options);
    const pool = createSlotPool(options, now);
    const claim = createClaimer(options);
    const aborted = abortSignalPromise(options.signal);
    let refused: PollEnd | null = null;

    const pauseUnlessSlotFrees = async (ms: number) => {
        const wake = new AbortController();
        await Promise.race([
            pause(ms, wake.signal),
            aborted,
            ...pool.pending(),
        ]);
        wake.abort();
    };

    const react = async (
        step: Exclude<ClaimStep, { kind: "refused" }>,
        health: RunnerHealth | null
    ) => {
        if (step.kind === "failed") {
            await pauseUnlessSlotFrees(step.backoffMs);
        } else if (step.kind === "idle") {
            const idleFor = pool.size === 0 ? now() - pool.idleSince : 0;
            await pauseUnlessSlotFrees(
                nextIdleWait(idleFor, options.pollIntervalMs)
            );
        } else {
            runLog(
                options.log,
                step.job
            )(
                `pegou ${step.job.command} ${step.job.slug} · etapa ${step.job.stageKey} · branch ${step.job.branch} · ${step.job.model}/${step.job.effort} · até ${step.job.maxTurns} turnos`
            );
            pool.start(step.job, blockedReasonOf(health, now()));
        }
    };

    while (!(options.signal.aborted || pool.revoked || refused)) {
        if (pool.size >= slots) {
            await Promise.race([...pool.pending(), aborted]);
            continue;
        }
        const health = await readHealth(options.health);
        if (!(await hasDiskSpace())) {
            await pauseUnlessSlotFrees(IDLE_POLL_MS);
            continue;
        }
        const step = await claim();
        if (step.kind === "refused") {
            refused = step.end;
        } else {
            await react(step, health);
        }
    }
    await Promise.allSettled(pool.pending());
    if (pool.revoked) {
        return { reason: "refused", code: "RUNNER_REVOKED" };
    }
    return refused ?? { reason: "stopped" };
}
