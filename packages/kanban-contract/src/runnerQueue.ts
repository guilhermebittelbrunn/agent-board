import { z } from "zod";

export const RUNNER_QUEUE_MAX = 200;

export const RUNNER_QUEUE_STATUSES = [
    "waiting",
    "retry",
    "usage_hold",
    "held_by_wip",
] as const;
export type RunnerQueueStatus = (typeof RUNNER_QUEUE_STATUSES)[number];

type QueuedRun = {
    id: string;
    queueRank: number | null;
    startedAt: string | null;
    queuedAt: string;
};

/** Without a stored rank, the order is the one runs had before the queue could be reordered. */
export const runnerQueueKey = (run: Omit<QueuedRun, "id">): number =>
    run.queueRank ?? Date.parse(run.startedAt ?? run.queuedAt);

export const compareRunnerQueue = (left: QueuedRun, right: QueuedRun): number =>
    runnerQueueKey(left) - runnerQueueKey(right) ||
    left.id.localeCompare(right.id);

/**
 * The new keys for a reorder: the same keys the runs already had, handed out in the new order, so
 * a run released later still lands after all of them. Keys stay strictly increasing so the tie
 * break by id never undoes the chosen order. Returns only the runs whose key changed.
 */
export function rerankRunnerQueue(
    current: { id: string; key: number }[],
    orderedIds: string[]
): Map<string, number> {
    const keys = current.map((run) => run.key).sort((a, b) => a - b);
    const before = new Map(current.map((run) => [run.id, run.key]));
    const changed = new Map<string, number>();
    let previous = Number.NEGATIVE_INFINITY;
    orderedIds.forEach((id, index) => {
        const rank = Math.max(keys[index] ?? previous + 1, previous + 1);
        previous = rank;
        if (before.get(id) !== rank) {
            changed.set(id, rank);
        }
    });
    return changed;
}

export const reorderRunnerQueueSchema = z
    .object({
        runIds: z.array(z.string().min(1)).min(1).max(RUNNER_QUEUE_MAX),
    })
    .refine(({ runIds }) => new Set(runIds).size === runIds.length);
