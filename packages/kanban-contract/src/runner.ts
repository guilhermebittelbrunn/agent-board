import { z } from "zod";
import type { AgentFeedbackItem } from "./agentResults";
import type { StageConfig, StageVerify } from "./boardConfig";
import type { CycleWorkOp } from "./cycleWork";
import { RUN_KINDS, type RunEndReason, type RunKind } from "./run";
import { RUNNER_RESUME_FAILURES, type RunResumeReason } from "./runResume";
import { runnerSessionBatchSchema } from "./sessionLog";
import { stageVerificationSchema } from "./stageVerification";

export const RUNNER_TOKEN_PREFIX = "kbl_";
const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const HEALTH_INTERVAL_HOURS = 6;
const CODE_TTL_MINUTES = 10;
const CLAIM_GRACE_MINUTES = 4;
const MAX_TYPED_CODE_LENGTH = 32;

export const RUNNER_CODE_TTL_MS = CODE_TTL_MINUTES * MINUTE_MS;
export const RUNNER_POLL_MS = 30_000;
/** After this long without work, the runner polls every `RUNNER_IDLE_POLL_MS` instead. */
export const RUNNER_IDLE_AFTER_MS = 300_000;
export const RUNNER_IDLE_POLL_MS = 120_000;
export const RUNNER_HEARTBEAT_MS = 30_000;
/** Longer than the idle poll, so a runner waiting for work does not show as offline. */
export const RUNNER_ONLINE_WINDOW_MS = 180_000;
/**
 * How long a local run may wait for its runner before it ends with `no_runner`. Longer than the
 * idle poll, so an online runner claims the run before it is closed.
 */
export const RUNNER_CLAIM_GRACE_MS = CLAIM_GRACE_MINUTES * MINUTE_MS;
/** The runner checks Claude Code, git and gh this often, and again when its clock jumps. */
export const RUNNER_HEALTH_INTERVAL_MS = HEALTH_INTERVAL_HOURS * HOUR_MS;
/** `lastSeenAt` is written at most this often, so polling does not cost one write per call. */
export const RUNNER_SEEN_WRITE_INTERVAL_MS = 30_000;

/** Crockford base32 without the letters that read like digits (I, L, O, U). */
export const RUNNER_CODE_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
export const RUNNER_CODE_LENGTH = 8;
const RUNNER_CODE = /^[0-9A-HJKMNP-TV-Z]{8}$/;
export const RUNNER_NAME = /^[A-Za-z0-9._-]{1,40}$/;
const SESSION_ID = /^[A-Za-z0-9-]{1,64}$/;

const RUNNER_SHORT_ID_LENGTH = 6;

/**
 * How a runner is told apart where people see it: the board's runner list, the card notes and
 * the runner's own terminal. Two runners of the same machine share the host name.
 */
export const shortRunnerId = (runnerId: string): string =>
    runnerId.slice(0, RUNNER_SHORT_ID_LENGTH);

export const normalizeRunnerCode = (code: string): string =>
    code.replaceAll("-", "").trim().toUpperCase();

/** `KQ7M4XPD` → `KQ7M-4XPD`, the way the board shows it. */
export const formatRunnerCode = (code: string): string =>
    `${code.slice(0, RUNNER_CODE_LENGTH / 2)}-${code.slice(RUNNER_CODE_LENGTH / 2)}`;

export const runnerRegisterSchema = z.object({
    code: z
        .string()
        .max(MAX_TYPED_CODE_LENGTH)
        .transform(normalizeRunnerCode)
        .pipe(z.string().regex(RUNNER_CODE)),
    name: z.string().regex(RUNNER_NAME),
});
export type RunnerRegisterInput = z.infer<typeof runnerRegisterSchema>;

export const RUNNER_EXITS = [
    "exited",
    "interrupted",
    "turn_limit",
    "deadline",
    "stopped",
    "error",
    "rejected",
    "usage_limited",
    "sandbox_unavailable",
] as const;
export type RunnerExit = (typeof RUNNER_EXITS)[number];

export const MAX_RUNNER_VERSION_LENGTH = 100;
const MAX_REPORTED_KINDS = 10;

/** Comments a run may hold waiting for its session to take them. */
export const RUN_PENDING_MESSAGES_MAX = 5;
const MAX_DELIVERED_IDS = 50;
const MAX_EVENT_ID_LENGTH = 128;

export const RUNNER_LOGIN_STATUSES = ["valid", "invalid", "unknown"] as const;
export type RunnerLoginStatus = (typeof RUNNER_LOGIN_STATUSES)[number];

/** `interactive` is the claude.ai sign-in, which ends in days; `long_lived_token` comes from `claude setup-token`. */
export const RUNNER_LOGIN_KINDS = [
    "interactive",
    "long_lived_token",
    "api_key",
    "other",
    "none",
] as const;
export type RunnerLoginKind = (typeof RUNNER_LOGIN_KINDS)[number];

const toolVersion = z
    .string()
    .trim()
    .min(1)
    .max(MAX_RUNNER_VERSION_LENGTH)
    .nullable();

/** What a runner reports about its machine. Named fields only: no token, e-mail or organization. */
export const runnerHealthSchema = z.object({
    claude: z.object({ installed: z.boolean(), version: toolVersion }),
    login: z.object({
        status: z.enum(RUNNER_LOGIN_STATUSES),
        kind: z.enum(RUNNER_LOGIN_KINDS),
        expiresAt: z.iso.datetime().nullable(),
    }),
    git: z.object({ installed: z.boolean(), version: toolVersion }),
    gh: z.object({ installed: z.boolean(), authenticated: z.boolean() }),
    node: z.object({ version: toolVersion }),
});
export type RunnerHealth = z.infer<typeof runnerHealthSchema>;

export const RUNNER_HEALTH_ISSUES = [
    "claude_missing",
    "login_invalid",
    "login_interactive",
    "git_missing",
    "gh_missing",
    "gh_unauthenticated",
] as const;
export type RunnerHealthIssue = (typeof RUNNER_HEALTH_ISSUES)[number];

export const RUNNER_BLOCKING_HEALTH_ISSUES: ReadonlySet<RunnerHealthIssue> =
    new Set(["claude_missing", "login_invalid"]);

const loginEnded = (login: RunnerHealth["login"], now: Date): boolean =>
    login.expiresAt !== null && Date.parse(login.expiresAt) <= now.getTime();

export function runnerHealthIssues(
    health: RunnerHealth,
    now: Date
): RunnerHealthIssue[] {
    const issues: RunnerHealthIssue[] = [];
    if (!health.claude.installed) {
        issues.push("claude_missing");
    } else if (
        health.login.status === "invalid" ||
        loginEnded(health.login, now)
    ) {
        issues.push("login_invalid");
    } else if (health.login.kind === "interactive") {
        issues.push("login_interactive");
    }
    if (!health.git.installed) {
        issues.push("git_missing");
    }
    if (!health.gh.installed) {
        issues.push("gh_missing");
    } else if (!health.gh.authenticated) {
        issues.push("gh_unauthenticated");
    }
    return issues;
}

/** A runner older than the report sends no health and keeps taking work. */
export function runnerHealthBlocksWork(
    health: RunnerHealth | null,
    now: Date
): boolean {
    return (
        health !== null &&
        runnerHealthIssues(health, now).some((issue) =>
            RUNNER_BLOCKING_HEALTH_ISSUES.has(issue)
        )
    );
}

/** How many stages one runner process may run at once; the board enforces it on claim too. */
export const RUNNER_MAX_SLOTS = 4;
export const RUNNER_DEFAULT_SLOTS = 1;

/** What a runner sent before it said which kinds of run it knows: only card stages. */
export const LEGACY_RUNNER_KINDS: readonly RunKind[] = ["card"];

/** A run with a work base of its own only goes to a runner that tells the two bases apart. */
export const canRunWork = (
    runner: { kinds: readonly RunKind[] },
    run: { kind: RunKind; workBase?: string | null }
): boolean =>
    runner.kinds.includes(run.kind) &&
    (!run.workBase || runner.kinds.includes("cycle"));

/**
 * The runner's poll. A runner older than this body sends `{}` and keeps getting only card
 * stages, so a kind of run it does not know waits for a runner that does. A malformed health
 * report becomes `null` instead of refusing the poll.
 */
export const runnerClaimSchema = z
    .object({
        version: z
            .string()
            .trim()
            .min(1)
            .max(MAX_RUNNER_VERSION_LENGTH)
            .optional(),
        kinds: z
            .array(z.enum(RUN_KINDS))
            .min(1)
            .max(MAX_REPORTED_KINDS)
            .optional(),
        health: runnerHealthSchema.optional().catch(undefined),
        slots: z.number().int().min(1).max(RUNNER_MAX_SLOTS).optional(),
        /** Whether this runner runs the stage's `verify`; an older one does not say. */
        verifies: z.boolean().optional(),
        /** The runner can write a card comment into the running session. */
        liveMessages: z.boolean().optional(),
    })
    .transform((input) => ({
        version: input.version ?? null,
        kinds: [...new Set(input.kinds ?? LEGACY_RUNNER_KINDS)],
        health: input.health ?? null,
        slots: input.slots ?? RUNNER_DEFAULT_SLOTS,
        verifies: input.verifies ?? false,
        liveMessages: input.liveMessages ?? false,
    }));
export type RunnerClaimRequest = z.input<typeof runnerClaimSchema>;
export type RunnerClaimInput = z.infer<typeof runnerClaimSchema>;

/**
 * How the board records a stage the runner closed for the agent. A refused job means the runner
 * does not know what the board sent, which only an update of the runner fixes.
 */
export function endReasonOfRunnerExit(
    runnerExit: RunnerExit | undefined
): RunEndReason {
    if (
        runnerExit === "turn_limit" ||
        runnerExit === "usage_limited" ||
        runnerExit === "sandbox_unavailable"
    ) {
        return runnerExit;
    }
    return runnerExit === "rejected" ? "runner_outdated" : "agent";
}

const deniedCount = z.number().int().min(0).optional().catch(undefined);
/** Comment event ids the session took. */
const deliveredIds = z
    .array(z.string().min(1).max(MAX_EVENT_ID_LENGTH))
    .max(MAX_DELIVERED_IDS)
    .optional()
    .catch(undefined);

export const runnerHeartbeatSchema = z.object({
    turns: z.number().int().min(0),
    permissionDenials: deniedCount,
    session: runnerSessionBatchSchema.optional().catch(undefined),
    verification: stageVerificationSchema.optional(),
    delivered: deliveredIds,
});
export type RunnerHeartbeatInput = z.infer<typeof runnerHeartbeatSchema>;

export const runnerFinishSchema = z.object({
    turns: z.number().int().min(0),
    durationMs: z.number().int().min(0),
    exit: z.enum(RUNNER_EXITS),
    sessionId: z.string().regex(SESSION_ID).optional(),
    /** Absent when the session never opened, or the runner predates the sandbox. */
    sandboxed: z.boolean().optional(),
    /** The runner kept the worktree of a session cut before its end, so the stage can continue. */
    worktreeKept: z.boolean().optional(),
    /** The session could not be resumed, so the run started over. */
    resumeFailed: z.enum(RUNNER_RESUME_FAILURES).optional(),
    permissionDenials: deniedCount,
    session: runnerSessionBatchSchema.optional().catch(undefined),
    delivered: deliveredIds,
});
export type RunnerFinishInput = z.infer<typeof runnerFinishSchema>;

/**
 * What a runner receives when it claims a run. Only the fields the session needs to start:
 * the spec, answers and comments reach the agent through `get_card`, as data.
 */
export type RunnerJob = {
    runId: string;
    kind: RunKind;
    boardId: string;
    /** The `--board` target: the card, the discovery when `kind` is `discovery`, or the audit when it is `audit`. */
    cardId: string;
    slug: string;
    stageKey: string;
    command: string;
    agent: string | null;
    model: StageConfig["model"];
    effort: StageConfig["effort"];
    maxTurns: number;
    branch: string;
    /**
     * `baseBranch` holds the configuration: permissions, hooks and commands. `workBase`, when set,
     * is where the task branch is born and what it is compared against.
     */
    repository: {
        owner: string;
        name: string;
        baseBranch: string;
        workBase?: string;
    };
    /** Set on a run of kind `cycle`. */
    cycleWork?: CycleWorkOp | null;
    /** What the branch needs before the session opens. */
    prepare?: { kind: "reapply"; shas: string[] } | null;
    /** The board's `protectedBranches`: the runner refuses commits on them and pushes to them. */
    protectedBranches: string[];
    install: string | null;
    deadlineAt: string;
    runToken: string;
    cycleId: string | null;
    discovery: { webSearch: boolean } | null;
    /** `allowedDomains` already holds the base domains; the runner adds the board's API host. */
    sandbox: { enabled: boolean; allowedDomains: string[] };
    /** The board's `secretScan`: the runner scans commits and pushes for secrets with Gitleaks. */
    secretScan: { enabled: boolean };
    /** Set on a continuation: resume this session in `worktrees/<worktreeId>`. Absent from an older API. */
    resume?: {
        sessionId: string;
        worktreeId: string;
        reason?: RunResumeReason;
    } | null;
    /** Set only when this runner has to run it before a success. Absent from an older API. */
    verify?: StageVerify | null;
};

export type RunnerRegisterResult = {
    runnerId: string;
    name: string;
    token: string;
};
export type RunnerClaimResult = { job: RunnerJob | null };
/** A card comment to write into the running session, repeated until the runner confirms it. */
export type RunnerLiveMessage = Pick<
    AgentFeedbackItem,
    "eventId" | "author" | "at" | "text"
> & {
    /** Pictures the session opens with `get_attachment`; absent when there is none. */
    attachments?: AgentFeedbackItem["attachments"];
};
/** `sessionSeq`: the last session event the board kept; an API without it ignored the batch. */
export type RunnerHeartbeatResult = {
    active: boolean;
    sessionSeq?: number;
    endReason?: RunEndReason;
    messages?: RunnerLiveMessage[];
};
export type RunnerFinishResult = { recorded: boolean };
