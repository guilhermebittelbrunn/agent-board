import { describe, expect, it } from "vitest";
import {
    describeFailure,
    FAILURE_ACTIONS,
    type FailureAction,
    type FailureCause,
    reportedCliError,
} from "../src/failure";
import { RUN_END_REASONS, type RunEndReason } from "../src/run";

describe("describeFailure", () => {
    it("has a cause and a known action for every end reason", () => {
        for (const endReason of RUN_END_REASONS) {
            const { cause, action } = describeFailure({ endReason });
            expect(cause).toBe(
                endReason === "agent" ? "stage_failed" : endReason
            );
            expect(FAILURE_ACTIONS).toContain(action);
        }
    });

    it.each<[RunEndReason | null, string | null, FailureCause, FailureAction]>([
        ["agent", null, "stage_failed", "open_log"],
        ["agent", "server_error", "claude_unavailable", "rerun"],
        ["agent", "max_output_tokens", "output_limit", "open_log"],
        ["agent", "authentication_failed", "claude_login", "open_runners"],
        ["agent", "error_during_execution", "claude_error", "open_log"],
        ["agent", "constructor", "claude_error", "open_log"],
        ["timeout", null, "timeout", "open_log"],
        ["dispatch_failed", null, "dispatch_failed", "rerun"],
        ["stopped", null, "stopped", "rerun"],
        ["no_runner", null, "no_runner", "open_runners"],
        ["no_credential", null, "no_credential", "open_scheduled_tasks"],
        ["turn_limit", null, "turn_limit", "continue"],
        ["runner_outdated", null, "runner_outdated", "open_runners"],
        [
            "cloud_unauthorized",
            null,
            "cloud_unauthorized",
            "open_scheduled_tasks",
        ],
        ["cloud_rate_limited", null, "cloud_rate_limited", "rerun"],
        ["runner_lost", null, "runner_lost", "open_runners"],
        ["usage_limited", null, "usage_limited", "rerun"],
        ["sandbox_unavailable", null, "sandbox_unavailable", "open_settings"],
        [null, "server_error", "unknown", "open_log"],
    ])("reads %s with %s as %s", (endReason, cliError, cause, action) => {
        expect(describeFailure({ endReason, cliError })).toEqual({
            cause,
            action,
        });
    });

    it("ignores the CLI error when the agent did not end the run", () => {
        expect(
            describeFailure({ endReason: "timeout", cliError: "server_error" })
                .cause
        ).toBe("timeout");
    });
});

describe("reportedCliError", () => {
    const failed = { outcome: "failed", cliError: "server_error" } as const;

    it("keeps the code only when the runner closed a broken session", () => {
        for (const runnerExit of ["exited", "error"] as const) {
            expect(reportedCliError({ ...failed, runnerExit })).toBe(
                "server_error"
            );
        }
        expect(reportedCliError(failed)).toBeNull();
        expect(
            reportedCliError({ ...failed, runnerExit: "turn_limit" })
        ).toBeNull();
        expect(
            reportedCliError({
                ...failed,
                outcome: "success",
                runnerExit: "error",
            })
        ).toBeNull();
    });
});
