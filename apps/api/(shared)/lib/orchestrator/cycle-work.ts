import {
    CYCLE_WORK_STAGE_KEY,
    type CycleWorkOp,
    cycleGateOf,
    effectiveLimits,
    findPullRequestStage,
    nextCycleWork,
    type RunEndReason,
    type StageOutcome,
} from "@repo/kanban-contract";
import type { CycleRecord } from "@/(shared)/mappers/cycle.mapper";
import { cycleRepository } from "@/(shared)/repositories/cycle.repository";
import { runRepository } from "@/(shared)/repositories/run.repository";
import { advanceOnIntegration, onCycleBranchClosed } from "./cycle";
import type { Board } from "./orchestrator";

const CYCLE_WORK_COMMAND = "/cycle-work";
const INSTALL_MINUTES = 10;
const MS_PER_MINUTE = 60_000;

function operationOf(
    board: Board,
    cycle: CycleRecord
): { op: CycleWorkOp; branch: string; slug: string | null } | null {
    const next = nextCycleWork(cycle);
    if (next.kind === "none" || !cycle.branch) {
        return null;
    }
    const cycleBranch = cycle.branch.name;
    if (next.kind === "finish") {
        return {
            op: { op: "finish", cycleBranch, base: board.config.baseBranch },
            branch: cycleBranch,
            slug: null,
        };
    }
    const item = cycle.items.find((entry) => entry.slug === next.slug);
    const taskBranch = item?.taskBranch;
    return taskBranch
        ? {
              op: {
                  op: "integrate",
                  slug: next.slug,
                  taskBranch,
                  cycleBranch,
              },
              branch: taskBranch,
              slug: next.slug,
          }
        : null;
}

/**
 * Queues whatever the cycle branch needs next. Safe to call after any transition and from the
 * board's clock: the transaction refuses a second live run.
 */
export async function driveCycle(
    board: Board,
    cycleId: string,
    now = new Date()
): Promise<string | null> {
    if (board.dispatchPause) {
        return null;
    }
    const cycle = await cycleRepository.findInBoard(board.id, cycleId);
    const work = cycle && operationOf(board, cycle);
    const stage =
        findPullRequestStage(board.config) ?? board.config.stages.at(-1);
    if (!(cycle && work && stage)) {
        return null;
    }
    const gate = cycleGateOf(board.config);
    const verify = gate.kind === "on" ? gate.verify : null;
    const minutes =
        INSTALL_MINUTES + (verify?.timeoutMinutes ?? INSTALL_MINUTES) * 2;
    return await runRepository.enqueueCycleRun({
        cycleId,
        run: {
            kind: "cycle",
            discoveryId: null,
            auditId: null,
            boardId: board.id,
            cardId: "",
            slug: "",
            stageKey: CYCLE_WORK_STAGE_KEY,
            command: CYCLE_WORK_COMMAND,
            agent: null,
            model: stage.model,
            effort: stage.effort,
            modelOverride: null,
            maxTurns: board.config.limits.maxTurnsPerStage,
            branch: work.branch,
            trigger: "cycle_work",
            triggeredBy: cycle.startedBy,
            cycleId,
            workBase: null,
            cycleWork: work.op,
            requestedExecutor: "local",
            verify,
        },
        measuring: work.slug,
        deadlineMs: minutes * MS_PER_MINUTE,
        now,
    });
}

export const close = (outcome: StageOutcome, endReason: RunEndReason) => ({
    status: "finished" as const,
    outcome,
    endReason,
    stoppedBy: null,
});

const SAYS_NOTHING_ABOUT_THE_WORK: ReadonlySet<RunEndReason> = new Set([
    "runner_lost",
    "stopped",
]);

/** The work ended without a result too many times: it is treated as checks that failed. */
async function giveUp(
    board: Board,
    cycleId: string,
    slug: string | null,
    now: Date
): Promise<void> {
    if (slug !== null) {
        await advanceOnIntegration(
            board,
            cycleId,
            [{ slug, result: "failed", code: "CYCLE_ITEM_GATE_FAILED" }],
            now
        );
        return;
    }
    const closed = await cycleRepository.closeBranch({
        cycleId,
        close: { phase: "ready", code: "CYCLE_FINISH_FAILED" },
        now,
    });
    if (closed) {
        await onCycleBranchClosed(board, closed, now);
    }
}

/**
 * Ends a run that brought no result. A lost runner says nothing about the work, so the same
 * operation is queued again; other endings count, up to the board's retry limit.
 */
export async function endCycleRun(input: {
    board: Board;
    runId: string;
    outcome: StageOutcome;
    endReason: RunEndReason;
    now: Date;
}): Promise<{ ignored: boolean }> {
    const { board, endReason, now } = input;
    const settled = await runRepository.settleCycleRun({
        runId: input.runId,
        close: close(input.outcome, endReason),
        unmeasured:
            input.outcome === "failed" &&
            !SAYS_NOTHING_ABOUT_THE_WORK.has(endReason),
        now,
    });
    if (settled.ignored || endReason === "stopped") {
        return { ignored: settled.ignored };
    }
    const { failed, cycleId } = settled;
    if (failed && failed.times > effectiveLimits(board).maxStageRetries) {
        await giveUp(board, cycleId, failed.slug, now);
    } else {
        await driveCycle(board, cycleId, now);
    }
    return { ignored: false };
}
