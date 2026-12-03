import { statfs } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";
import type { RunnerHealth } from "@repo/kanban-contract";
import {
    isFirestoreQuotaExceeded,
    isUnauthorized,
    type RunnerApi,
} from "./api.ts";
import { blocksWork, type HealthMonitor } from "./health.ts";
import { type JobContext, runJob } from "./run-job.ts";

/**
 * Copies of `RUNNER_POLL_MS`, `RUNNER_IDLE_POLL_MS` and `RUNNER_IDLE_AFTER_MS` from
 * `@repo/kanban-contract`, which this CLI cannot import at run time (see `config.ts`). A test
 * keeps them equal.
 */
export const POLL_MS = 30_000;
export const IDLE_POLL_MS = 120_000;
export const IDLE_AFTER_MS = 300_000;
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

export type PollOptions = Omit<JobContext, "signal" | "blockedReason"> & {
    api: RunnerApi;
    health?: HealthMonitor;
    pollIntervalMs: number;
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
            return false;
        }
        if (lowDisk) {
            options.log("espaço em disco liberado; voltando a buscar trabalho");
        }
        lowDisk = false;
        return true;
    };
}

/** Polls the board for work, one run at a time, until stopped or refused by the API. */
export async function pollForWork(options: PollOptions): Promise<PollEnd> {
    const now = options.now ?? Date.now;
    const pause = options.sleep ?? wait;
    const hasDiskSpace = createDiskGuard(options);
    let failures = 0;
    let idleSince = now();
    while (!options.signal.aborted) {
        const health = await readHealth(options.health);
        if (!(await hasDiskSpace())) {
            await pause(IDLE_POLL_MS, options.signal);
            continue;
        }
        let job: Awaited<ReturnType<RunnerApi["claim"]>>["job"];
        try {
            job = (await options.api.claim()).job;
            failures = 0;
        } catch (error) {
            if (isUnauthorized(error)) {
                return {
                    reason: "refused",
                    code: error.code ?? "RUNNER_TOKEN_INVALID",
                };
            }
            failures += 1;
            const backoff = failureBackoff(failures, options.pollIntervalMs);
            options.log(failureMessage(error, backoff));
            await pause(backoff, options.signal);
            continue;
        }
        if (job === null) {
            await pause(
                nextIdleWait(now() - idleSince, options.pollIntervalMs),
                options.signal
            );
            continue;
        }
        options.log(
            `pegou ${job.command} ${job.slug} · etapa ${job.stageKey} · branch ${job.branch} · ${job.model}/${job.effort} · até ${job.maxTurns} turnos · run ${job.runId}`
        );
        const result = await runJob(job, {
            ...options,
            blockedReason: blockedReasonOf(health, now()),
        });
        idleSince = now();
        if (result.revoked) {
            return { reason: "refused", code: "RUNNER_REVOKED" };
        }
    }
    return { reason: "stopped" };
}
