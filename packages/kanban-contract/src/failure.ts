import { z } from "zod";
import type { StageOutcome } from "./cardState";
import type { RunEndReason } from "./run";
import type { RunnerExit } from "./runner";

export const FAILURE_ACTIONS = [
    "rerun",
    "continue",
    "open_log",
    "open_runners",
    "open_scheduled_tasks",
    "open_settings",
] as const;
export type FailureAction = (typeof FAILURE_ACTIONS)[number];

type CliFailureCause =
    | "claude_unavailable"
    | "output_limit"
    | "claude_login"
    | "claude_error";

export type FailureCause =
    | Exclude<RunEndReason, "agent">
    | CliFailureCause
    | "stage_failed"
    | "unknown";

const CAUSE_OF_CLI_ERROR = new Map<string, CliFailureCause>([
    ["server_error", "claude_unavailable"],
    ["max_output_tokens", "output_limit"],
    ["authentication_failed", "claude_login"],
]);

const ACTION_OF_CAUSE: Record<FailureCause, FailureAction> = {
    stage_failed: "open_log",
    claude_unavailable: "rerun",
    output_limit: "open_log",
    claude_login: "open_runners",
    claude_error: "open_log",
    timeout: "open_log",
    dispatch_failed: "rerun",
    stopped: "rerun",
    no_runner: "open_runners",
    no_credential: "open_scheduled_tasks",
    turn_limit: "continue",
    runner_outdated: "open_runners",
    cloud_unauthorized: "open_scheduled_tasks",
    cloud_rate_limited: "rerun",
    runner_lost: "open_runners",
    usage_limited: "rerun",
    sandbox_unavailable: "open_settings",
    unknown: "open_log",
};

function causeOf(
    endReason: RunEndReason | null,
    cliError: string | null
): FailureCause {
    if (endReason === null) {
        return "unknown";
    }
    if (endReason !== "agent") {
        return endReason;
    }
    return cliError === null
        ? "stage_failed"
        : (CAUSE_OF_CLI_ERROR.get(cliError) ?? "claude_error");
}

/** Why a run failed and what usually fixes it; the screen decides whether this person can do it. */
export function describeFailure(run: {
    endReason: RunEndReason | null;
    cliError?: string | null;
}): { cause: FailureCause; action: FailureAction } {
    const cause = causeOf(run.endReason, run.cliError ?? null);
    return { cause, action: ACTION_OF_CAUSE[cause] };
}

/** The codes change between Claude Code versions, so any short identifier is accepted. */
export const cliErrorSchema = z.string().regex(/^[a-z0-9_]{1,64}$/);

/** Only a session the runner itself closed can carry a CLI error; from anyone else it is dropped. */
export function reportedCliError(input: {
    outcome: StageOutcome;
    runnerExit?: RunnerExit;
    cliError?: string;
}): string | null {
    const closedByRunner =
        input.outcome === "failed" &&
        (input.runnerExit === "exited" || input.runnerExit === "error");
    return closedByRunner ? (input.cliError ?? null) : null;
}
