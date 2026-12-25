const RUNNER_WAIT_MINUTES = 15;
const MS_PER_MINUTE = 60_000;

export const RUN_RESUME_RUNNER_WAIT_MS = RUNNER_WAIT_MINUTES * MS_PER_MINUTE;
export const MAX_TIMEOUT_RESUMES = 1;

export const RUN_RESUME_REASONS = [
    "turn_limit",
    "usage_limited",
    "timeout",
] as const;
export type RunResumeReason = (typeof RUN_RESUME_REASONS)[number];

/** Why a run that should have continued a session started over. */
export const RUN_RESTART_REASONS = [
    "worktree_gone",
    "session_unavailable",
    "runner_unavailable",
] as const;
export type RunRestartReason = (typeof RUN_RESTART_REASONS)[number];

/** What only the runner can find out, sent on finish. */
export const RUNNER_RESUME_FAILURES = [
    "worktree_gone",
    "session_unavailable",
] as const;
export type RunnerResumeFailure = (typeof RUNNER_RESUME_FAILURES)[number];

export const isAutomaticResume = (reason: RunResumeReason): boolean =>
    reason !== "turn_limit";
