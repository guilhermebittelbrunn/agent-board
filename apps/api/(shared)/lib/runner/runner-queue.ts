import type { RunnerQueueStatus } from "@repo/kanban-contract";
import type { RunnerQueueDTO, RunnerQueueItemDTO } from "@repo/sdk/src/types";
import type { RunRecord } from "@/(shared)/mappers/run.mapper";
import type { RunnerRecord } from "@/(shared)/mappers/runner.mapper";
import { boardRepository } from "@/(shared)/repositories/board.repository";
import { runnerRepository } from "@/(shared)/repositories/runner.repository";
import { activeUsageHold } from "./runner-claim";

/** A retry time still ahead is a Claude usage hold when one of the person's runners is held. */
export function runnerQueueStatusOf(
    run: Pick<RunRecord, "status" | "notBefore">,
    hasUsageHold: boolean,
    now: Date
): { status: RunnerQueueStatus; resumesAt: string | null } {
    if (run.status === "queued") {
        return { status: "held_by_wip", resumesAt: null };
    }
    const retryAhead =
        run.notBefore !== null && Date.parse(run.notBefore) > now.getTime();
    if (!retryAhead) {
        return { status: "waiting", resumesAt: null };
    }
    return {
        status: hasUsageHold ? "usage_hold" : "retry",
        resumesAt: run.notBefore,
    };
}

export function toRunnerQueueItemDTO(
    run: RunRecord,
    context: {
        hasUsageHold: boolean;
        now: Date;
        boardNames: ReadonlyMap<string, string>;
        runnerNames: ReadonlyMap<string, string>;
    }
): RunnerQueueItemDTO {
    const { status, resumesAt } = runnerQueueStatusOf(
        run,
        context.hasUsageHold,
        context.now
    );
    return {
        runId: run.id,
        kind: run.kind,
        boardId: run.boardId,
        boardName: context.boardNames.get(run.boardId) ?? null,
        cardId: run.cardId,
        slug: run.slug,
        discoveryId: run.discoveryId,
        auditId: run.auditId,
        stageKey: run.stageKey,
        status,
        resumesAt,
        pinnedRunnerName:
            run.continuation === null
                ? null
                : (context.runnerNames.get(run.continuation.runnerId) ?? null),
    };
}

export async function readRunnerQueue(
    userId: string,
    now: Date
): Promise<RunnerQueueDTO> {
    const [{ waiting, held }, runners] = await Promise.all([
        runnerRepository.listQueue(userId),
        runnerRepository.listByUser(userId),
    ]);
    const boards = await boardRepository.listByIds([
        ...new Set([...waiting, ...held].map((run) => run.boardId)),
    ]);
    const context = {
        hasUsageHold: runners.some(
            (runner: RunnerRecord) => activeUsageHold(runner, now) !== null
        ),
        now,
        boardNames: new Map(boards.map((board) => [board.id, board.name])),
        runnerNames: new Map(runners.map((runner) => [runner.id, runner.name])),
    };
    return {
        waiting: waiting.map((run) => toRunnerQueueItemDTO(run, context)),
        held: held.map((run) => toRunnerQueueItemDTO(run, context)),
    };
}
