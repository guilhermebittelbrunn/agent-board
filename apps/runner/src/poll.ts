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

export type PollOptions = Omit<JobContext, "signal" | "blockedReason"> & {
    api: RunnerApi;
    health?: HealthMonitor;
    pollIntervalMs: number;
    /** Ends polling; a run in progress is stopped and reported as interrupted. */
    signal: AbortSignal;
    now?: () => number;
    sleep?: (ms: number, signal: AbortSignal) => Promise<unknown>;
};

export type PollEnd =
    | { reason: "stopped" }
    | { reason: "refused"; code: string };

const wait = (ms: number, signal: AbortSignal) =>
    sleep(ms, undefined, { signal }).catch(() => null);

/** Without work for `IDLE_AFTER_MS`, the runner polls every `IDLE_POLL_MS` until it gets some. */
export const nextIdleWait = (idleForMs: number, baseMs: number): number =>
    idleForMs >= IDLE_AFTER_MS ? Math.max(baseMs, IDLE_POLL_MS) : baseMs;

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

/** Polls the board for work, one run at a time, until stopped or refused by the API. */
export async function pollForWork(options: PollOptions): Promise<PollEnd> {
    const now = options.now ?? Date.now;
    const pause = options.sleep ?? wait;
    let failures = 0;
    let idleSince = now();
    while (!options.signal.aborted) {
        const health = (await options.health?.refreshIfDue()) ?? null;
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
