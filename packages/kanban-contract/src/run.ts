import type { Question, StageDecision } from "./agentContract";
import type { BoardConfig } from "./boardConfig";
import type { CardLane } from "./boardLanes";
import type { CardPendingAsk } from "./cardEvent";
import type { CardState, StageOutcome } from "./cardState";
import {
    type PullRequestActionTarget,
    type PullRequestReviewState,
    pullRequestActionRefusal,
} from "./pullRequest";
import { canApproveSpec } from "./specAuthoring";
import type { StageResult } from "./stageResult";

export const RUN_STATUSES = [
    "queued",
    "running",
    "finished",
    "stopped",
] as const;
export type RunStatus = (typeof RUN_STATUSES)[number];

export const RUN_END_REASONS = [
    "agent",
    "timeout",
    "dispatch_failed",
    "stopped",
    "no_runner",
    "no_credential",
    "turn_limit",
    "runner_outdated",
    "cloud_unauthorized",
    "cloud_rate_limited",
    "runner_lost",
    "usage_limited",
    "sandbox_unavailable",
] as const;
export type RunEndReason = (typeof RUN_END_REASONS)[number];

/** A claimed run with no heartbeat for this long lost its runner; six heartbeats fit in it. */
export const RUN_HEARTBEAT_LOST_MS = 180_000;

/** The board's clock moves at most this often, adding up every runner poll and every open screen. */
export const BOARD_CLOCK_INTERVAL_MS = 60_000;

export const RUN_KINDS = [
    "card",
    "discovery",
    "audit",
    "setup",
    "cycle",
] as const;
export type RunKind = (typeof RUN_KINDS)[number];

export const RUN_TRIGGERS = [
    "drag",
    "rerun",
    "approve",
    "answer",
    "transition",
    "pr_comment",
    "pr_conflict",
    "pr_checks",
    "cycle",
    "retry",
    "discovery",
    "usage_limit",
    "backlog_audit",
    "discard",
    "continue",
    "repo_setup",
    "dependency",
    "cycle_conflict",
    "cycle_gate",
    "cycle_work",
] as const;
export type RunTrigger = (typeof RUN_TRIGGERS)[number];

const RETRYABLE_END_REASONS: ReadonlySet<RunEndReason> = new Set([
    "agent",
    "dispatch_failed",
    "timeout",
    "no_runner",
    "runner_lost",
]);

/**
 * A failure the board runs again on its own. A turn limit would spend the same budget and stop
 * at the same place; a missing credential and an outdated runner fail again until a person acts.
 */
export function isRetryableFailure(
    outcome: StageOutcome,
    endReason: RunEndReason
): boolean {
    return outcome === "failed" && RETRYABLE_END_REASONS.has(endReason);
}

/** From the runner picking the run up (or its start, when no runner did) to its end. */
export function runDurationMs(run: {
    claimedAt: string | null;
    startedAt: string | null;
    finishedAt: string | null;
}): number | null {
    const start = run.claimedAt ?? run.startedAt;
    if (start === null || run.finishedAt === null) {
        return null;
    }
    return Math.max(0, Date.parse(run.finishedAt) - Date.parse(start));
}

const FIVE_MINUTES_MS = 300_000;
const ONE_HOUR_MS = 3_600_000;
const CONTINUE_WINDOW_HOURS = 72;
const EIGHT_DAYS_MS = 691_200_000;
const USAGE_LIMIT_MARGIN_MS = FIVE_MINUTES_MS;
const USAGE_LIMIT_FALLBACK_WAIT_MS = ONE_HOUR_MS;
/** How many times one stage may continue a session that hit the turn limit. */
export const MAX_STAGE_CONTINUATIONS = 1;
/** The runner drops a kept worktree after this long; the board stops offering to continue at the same time. */
export const RUN_CONTINUE_WINDOW_MS = CONTINUE_WINDOW_HOURS * ONE_HOUR_MS;
/** The weekly allowance resets within a week; anything further is not a reset time. */
export const USAGE_LIMIT_MAX_WAIT_MS = EIGHT_DAYS_MS;

/** A reset time still ahead of `now`; a past or unparsable one counts as unknown. */
function futureReset(resetAt: string | null, now: Date): number | null {
    const at = resetAt === null ? Number.NaN : Date.parse(resetAt);
    return Number.isFinite(at) && at > now.getTime() ? at : null;
}

/** When a stage stopped by the subscription's usage limit runs again. */
export function usageLimitResumeAt(resetAt: string | null, now: Date): Date {
    const reset = futureReset(resetAt, now);
    const wait =
        reset === null
            ? USAGE_LIMIT_FALLBACK_WAIT_MS
            : Math.min(
                  reset - now.getTime() + USAGE_LIMIT_MARGIN_MS,
                  USAGE_LIMIT_MAX_WAIT_MS
              );
    return new Date(now.getTime() + wait);
}

/**
 * Without a reset time the board waits once; a run that came from that wait and hit the limit
 * again, still without a time, fails like any other stage instead of looping.
 */
export function waitsForUsageLimit(input: {
    resetAt: string | null;
    now: Date;
    previousTrigger: RunTrigger | undefined;
}): boolean {
    return (
        futureReset(input.resetAt, input.now) !== null ||
        input.previousTrigger !== "usage_limit"
    );
}

const FIRST_RETRY_WAIT_MS = 30_000;
const SECOND_RETRY_WAIT_MS = 120_000;
const LATER_RETRY_WAIT_MS = 300_000;
const RETRY_BACKOFF_MS = [
    FIRST_RETRY_WAIT_MS,
    SECOND_RETRY_WAIT_MS,
    LATER_RETRY_WAIT_MS,
] as const;

/**
 * How long the board waits before the retry number `attempt` (1 for the first) starts. The wait
 * grows so a runner that went offline, or a machine that suspended, has time to come back.
 */
export function retryBackoffMs(attempt: number): number {
    const index = Math.min(
        Math.max(attempt, 1) - 1,
        RETRY_BACKOFF_MS.length - 1
    );
    return RETRY_BACKOFF_MS[index];
}

export const LAST_RUN_SUMMARY_MAX = 280;
const HEADING_MARKS = /^#+\s*/;

/** The stage report kept on the card: enough to say why it ended, never the whole markdown. */
export function truncateRunSummary(summary: string): string {
    const trimmed = summary.trim();
    return trimmed.length <= LAST_RUN_SUMMARY_MAX
        ? trimmed
        : `${trimmed.slice(0, LAST_RUN_SUMMARY_MAX - 1).trimEnd()}…`;
}

/** The first line of a stage report, without the markdown heading marks; `null` when empty. */
export function runSummaryHeadline(
    summary: string | null | undefined
): string | null {
    const line = (summary ?? "")
        .split("\n")
        .map((candidate) => candidate.replace(HEADING_MARKS, "").trim())
        .find((candidate) => candidate !== "");
    return line ?? null;
}

export const STAGE_EXECUTOR_KINDS = ["fake", "local", "cloud"] as const;
export type StageExecutorKind = (typeof STAGE_EXECUTOR_KINDS)[number];

export type RunPerson = { userId: string; login: string };

export type CardLastRunContinuation = {
    runnerName: string;
    /** Who triggered the run, which is the owner of the runner. */
    ownerLogin: string;
    keptAt: string;
    /** Continuations this stage already made; 0 on the original run. */
    continuations: number;
};

/** The last run of a card, kept on the card so the board explains its state without reading runs. */
export type CardLastRun = {
    id: string;
    stageKey: string;
    status: RunStatus;
    outcome: StageOutcome | null;
    endReason: RunEndReason | null;
    stoppedByLogin: string | null;
    finishedAt: string | null;
    /** The stage report, cut at `LAST_RUN_SUMMARY_MAX`; absent on runs closed before it was kept. */
    summary?: string | null;
    /** Set when the runner kept the worktree after a turn limit; absent elsewhere. */
    continuation?: CardLastRunContinuation | null;
    /** The error Claude Code reported; absent on runs closed before it was kept. */
    cliError?: string | null;
    /** `null` when the run never started; absent on runs closed before it was kept. */
    executor?: StageExecutorKind | null;
    triggeredBy?: RunPerson | null;
};

export const CARD_RUN_PHASES = ["queued", "waiting_runner", "running"] as const;
/**
 * `queued`: waiting for a slot in the column or for its retry time. `waiting_runner`: started,
 * no runner took it yet. `running`: a runner or the board's own executor is on it.
 */
export type CardRunPhase = (typeof CARD_RUN_PHASES)[number];

/** The card's live run as the board shows it, so "running" never hides a run nobody took. */
export type CardActiveRun = {
    id: string;
    phase: CardRunPhase;
    runnerName: string | null;
    claimedAt: string | null;
    startedAt: string | null;
    /** A retry does not start before this instant. */
    notBefore: string | null;
    /** The wait is the subscription's usage limit, not a retry. */
    waitsForUsageLimit?: boolean;
    /** The runner that kept the session this run continues. */
    continuesOn?: string | null;
    /** The runner that took the run can receive comments while the session runs; absent is `false`. */
    acceptsMessages?: boolean;
};

type StageSettings = BoardConfig["stages"][number];

/**
 * What an executor receives to run a stage. Only the expected fields: the spec, comments
 * and answers stay on the card, where the agent reads them as data.
 */
export type StageDispatch = {
    runId: string;
    kind: RunKind;
    boardId: string;
    cardId: string;
    slug: string;
    stageKey: string;
    command: string;
    agent: string | null;
    model: StageSettings["model"];
    effort: StageSettings["effort"];
    maxTurns: number;
    branch: string;
    repository: { owner: string; name: string };
    triggeredBy: RunPerson;
    /** The cycle the run belongs to; the agent then decides on its own instead of asking. */
    cycleId: string | null;
    /** Set on a discovery run, which has no card. */
    discoveryId: string | null;
    baseBranch: string;
};

export type ActiveRunView = {
    runId: string;
    cardId: string;
    slug: string;
    stageKey: string;
    command: string;
    cycleId: string | null;
    startedAt: Date;
};

export type ExecutorReport = {
    runId: string;
    outcome: StageOutcome;
    summary: string;
    questions?: Question[];
    decisions?: StageDecision[];
    result?: StageResult;
};

export type StageDispatchFailure =
    | "dispatch_failed"
    | "cloud_unauthorized"
    | "cloud_rate_limited";

export type StageDispatchResult =
    | { ok: true; sessionUrl: string | null }
    | { ok: false; reason: string; endReason?: StageDispatchFailure };

export type StageExecutor = {
    kind: StageExecutorKind;
    dispatch(input: StageDispatch): Promise<StageDispatchResult>;
    cancel(runId: string): Promise<void>;
    /** Results the executor learned on its own; an executor whose agent reports back does not need it. */
    collect?(runs: ActiveRunView[], now: Date): Promise<ExecutorReport[]>;
};

export type CardRunActions = {
    rerun: boolean;
    stop: boolean;
    approve: boolean;
    /** Another writing round on a finished spec draft; it only starts with a request. */
    revise: boolean;
};

export type CardRunActionsInput = {
    lane: CardLane;
    stageKey: string | null;
    state: CardState;
    activeRunId: string | null;
    pendingAsk: CardPendingAsk | null;
    lastRun: CardLastRun | null;
};

const NO_ACTIONS: CardRunActions = {
    rerun: false,
    stop: false,
    approve: false,
    revise: false,
};

export const CARD_TURNS = ["runner", "waiting_runner", "you", "none"] as const;
export type CardTurn = (typeof CARD_TURNS)[number];

export type CardTurnInput = CardRunActionsInput & {
    activeRun?: CardActiveRun | null;
    pullRequest:
        | (PullRequestActionTarget & {
              reviewsSummary: PullRequestReviewState | null;
          })
        | null;
};

export type CardTurnOptions = {
    /** As `pullRequestRequiresChecks` of the board; absent means `true`. */
    requireChecks?: boolean;
};

function readyToMerge(card: CardTurnInput, options: CardTurnOptions): boolean {
    return (
        card.lane === "stage" &&
        card.state === "idle" &&
        pullRequestActionRefusal("merge", {
            pullRequest: card.pullRequest,
            activeRunId: card.activeRunId,
            conflictCommand: undefined,
            requireChecks: options.requireChecks,
        }) === null
    );
}

/** Someone asked for changes on the open pull request and no run is on the card. */
export function hasRequestedChanges(card: CardTurnInput): boolean {
    return (
        card.lane === "stage" &&
        card.activeRunId === null &&
        card.pullRequest?.state === "open" &&
        card.pullRequest.reviewsSummary === "changes_requested"
    );
}

/**
 * Whose move it is on the card. `you`: a question, a failure, an approval, a change request or a
 * merge waits for a person. `waiting_runner`: the run is queued or started but no runner took it
 * yet.
 */
export function cardTurn(
    card: CardTurnInput,
    options: CardTurnOptions = {}
): CardTurn {
    if (card.activeRunId !== null) {
        const phase =
            card.activeRun?.id === card.activeRunId
                ? card.activeRun.phase
                : null;
        if (phase === "running") {
            return "runner";
        }
        if (phase === null && card.state === "running") {
            return "runner";
        }
        return "waiting_runner";
    }
    if (
        card.pendingAsk !== null ||
        card.state === "failed" ||
        card.state === "waiting_input" ||
        isAwaitingApproval(card) ||
        hasRequestedChanges(card) ||
        readyToMerge(card, options)
    ) {
        return "you";
    }
    return "none";
}

/** The stage before this one finished and the board asks a person before going on. */
export function isAwaitingApproval(card: CardRunActionsInput): boolean {
    return (
        card.lane === "stage" &&
        card.stageKey !== null &&
        card.activeRunId === null &&
        card.state === "idle" &&
        card.lastRun?.status === "finished" &&
        card.lastRun.outcome === "success" &&
        card.lastRun.stageKey !== card.stageKey
    );
}

function canRunAgain(card: CardRunActionsInput): boolean {
    if (card.state === "failed") {
        return true;
    }
    if (card.state === "waiting_input") {
        return card.pendingAsk === null;
    }
    if (card.state !== "idle") {
        return false;
    }
    return card.lastRun === null || card.lastRun.status === "stopped";
}

/**
 * The run buttons a card offers. The API repeats every check before acting; this only
 * decides what the screen shows.
 */
export function cardRunActions(
    card: CardRunActionsInput,
    options: { canTrigger: boolean; executorAvailable: boolean }
): CardRunActions {
    if (!(options.canTrigger && options.executorAvailable)) {
        return NO_ACTIONS;
    }
    if (card.activeRunId !== null) {
        return { ...NO_ACTIONS, stop: true };
    }
    const runsStages = card.lane === "stage" || card.lane === "drafts";
    if (!runsStages || card.stageKey === null) {
        return NO_ACTIONS;
    }
    const approve = isAwaitingApproval(card);
    return {
        rerun: !approve && canRunAgain(card),
        stop: false,
        approve,
        revise: canApproveSpec(card),
    };
}

export const CARD_CONTINUE_REFUSALS = [
    "not_continuable",
    "limit_reached",
    "expired",
] as const;
export type CardContinueRefusal = (typeof CARD_CONTINUE_REFUSALS)[number];

/** Why a card cannot continue its stage; `null` when it can. Shared by the API and the screen. */
export function cardContinueRefusal(
    card: Pick<
        CardRunActionsInput,
        "lane" | "stageKey" | "state" | "activeRunId" | "lastRun"
    >,
    now: Date
): CardContinueRefusal | null {
    const { lastRun } = card;
    const continuation = lastRun?.continuation ?? null;
    if (
        !(card.lane === "stage" || card.lane === "drafts") ||
        card.activeRunId !== null ||
        card.state !== "failed" ||
        lastRun?.endReason !== "turn_limit" ||
        lastRun.stageKey !== card.stageKey ||
        continuation === null
    ) {
        return "not_continuable";
    }
    if (continuation.continuations >= MAX_STAGE_CONTINUATIONS) {
        return "limit_reached";
    }
    return now.getTime() >=
        Date.parse(continuation.keptAt) + RUN_CONTINUE_WINDOW_MS
        ? "expired"
        : null;
}
