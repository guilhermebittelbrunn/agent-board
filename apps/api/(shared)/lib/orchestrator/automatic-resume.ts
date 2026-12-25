import {
    isAutomaticResume,
    MAX_TIMEOUT_RESUMES,
    RUN_CONTINUE_WINDOW_MS,
    type RunEndReason,
} from "@repo/kanban-contract";
import type { RunContinuation, RunRecord } from "@/(shared)/mappers/run.mapper";

export type AutomaticResume =
    | { ok: true; continuation: RunContinuation; timeoutResumes: number }
    | { ok: false; reason: "window_expired" | "timeout_ceiling" | null };

/** Whether the run that follows one cut by the usage limit or the deadline continues its session. */
export function automaticResume(
    run: Pick<
        RunRecord,
        | "id"
        | "kind"
        | "runnerId"
        | "runnerName"
        | "sessionId"
        | "worktreeId"
        | "continuation"
        | "timeoutResumes"
    >,
    input: { endReason: RunEndReason; startsAt: Date; keptAt: Date }
): AutomaticResume {
    const { endReason } = input;
    if (
        (endReason !== "usage_limited" && endReason !== "timeout") ||
        run.kind !== "card" ||
        run.runnerId === null ||
        run.sessionId === null ||
        run.worktreeId === null
    ) {
        return { ok: false, reason: null };
    }
    if (endReason === "timeout" && run.timeoutResumes >= MAX_TIMEOUT_RESUMES) {
        return { ok: false, reason: "timeout_ceiling" };
    }
    if (
        input.startsAt.getTime() >=
        input.keptAt.getTime() + RUN_CONTINUE_WINDOW_MS
    ) {
        return { ok: false, reason: "window_expired" };
    }
    return {
        ok: true,
        continuation: {
            fromRunId: run.id,
            runnerId: run.runnerId,
            runnerName: run.runnerName,
            sessionId: run.sessionId,
            worktreeId: run.worktreeId,
            number: run.continuation?.number ?? 0,
            reason: endReason,
        },
        timeoutResumes: run.timeoutResumes + (endReason === "timeout" ? 1 : 0),
    };
}

/** The card names the runner only while the board itself is resuming on it. */
export const continuesOnOf = (
    continuation: RunContinuation | null
): { continuesOn?: string } =>
    continuation !== null &&
    isAutomaticResume(continuation.reason) &&
    continuation.runnerName !== null
        ? { continuesOn: continuation.runnerName }
        : {};
