import {
    type CycleWorkOp,
    cycleWorkOpSchema,
    isAutomaticResume,
    REQUESTED_EXECUTORS,
    type RequestedExecutor,
    RUN_END_REASONS,
    RUN_KINDS,
    RUN_RESTART_REASONS,
    RUN_RESUME_REASONS,
    RUN_STATUSES,
    RUN_TRIGGERS,
    type RunEndReason,
    type RunKind,
    type RunLastAction,
    type RunModelChoice,
    type RunPerson,
    type RunRestartReason,
    type RunResumeReason,
    type RunStatus,
    type RunTrigger,
    runDurationMs,
    runModelChoiceSchema,
    STAGE_EXECUTOR_KINDS,
    STAGE_OUTCOMES,
    STAGE_VERIFY_GATES,
    type StageConfig,
    type StageExecutorKind,
    type StageOutcome,
    type StageVerification,
    type StageVerify,
    type StageVerifyGate,
    shortRunnerId,
    stageVerificationSchema,
    stageVerifySchema,
} from "@repo/kanban-contract";
import type { CardRunDTO, RunDTO } from "@repo/sdk/src/types";
import type { AllOptional } from "@repo/shared/utils";
import { normalizeFirestoreInstant } from "@repo/shared/utils";
import Mapper from "./Mapper";

export const RUN_TABLE = "run";

export const modelChoiceOrNull = (value: unknown): RunModelChoice | null => {
    const parsed = runModelChoiceSchema.safeParse(value);
    return parsed.success ? parsed.data : null;
};

const stageVerifyOrNull = (value: unknown): StageVerify | null => {
    const parsed = stageVerifySchema.safeParse(value);
    return parsed.success ? parsed.data : null;
};

const verificationOrNull = (value: unknown): StageVerification | null => {
    const parsed = stageVerificationSchema.safeParse(value);
    return parsed.success ? parsed.data : null;
};

export type RunFirestoreRow = Record<string, unknown> & { id: string };

/** Ties a continuation to the runner, session and worktree it resumes. */
export type RunContinuation = {
    fromRunId: string;
    runnerId: string;
    sessionId: string;
    worktreeId: string;
    runnerName: string | null;
    /** Counts the manual continuations of a stage; an automatic resume inherits it. */
    number: number;
    reason: RunResumeReason;
};

/** The stored run as the API sees it; `RunDTO` is what leaves the API. */
export type RunRecord = {
    id: string;
    /** `discovery` runs have no card: `cardId` and `slug` are empty and `discoveryId` is set. */
    kind: RunKind;
    discoveryId: string | null;
    /** `audit` runs have no card either: `auditId` points to the backlog audit. */
    auditId: string | null;
    /** `setup` runs have no board or card: `setupId` points to the repository setup they adapt. */
    setupId: string | null;
    boardId: string;
    cardId: string;
    slug: string;
    stageKey: string;
    command: string;
    agent: string | null;
    model: StageConfig["model"];
    effort: StageConfig["effort"];
    maxTurns: number;
    branch: string;
    trigger: RunTrigger;
    triggeredBy: RunPerson;
    /** The cycle the run belongs to, copied from the card when the run is queued. */
    cycleId: string | null;
    /** Where the task branch is born, copied when queued; `null` means the configured base branch. */
    workBase?: string | null;
    /** Only on a run of kind `cycle`. */
    cycleWork?: CycleWorkOp | null;
    /** What the person who triggered asked for; `executor` is who ran it. */
    requestedExecutor: RequestedExecutor;
    modelOverride: RunModelChoice | null;
    executor: StageExecutorKind | null;
    status: RunStatus;
    /** `true` while queued or running; equality on it is how a board finds its live runs. */
    active: boolean;
    outcome: StageOutcome | null;
    endReason: RunEndReason | null;
    stoppedBy: RunPerson | null;
    /** The error Claude Code reported when the session broke; `null` otherwise. */
    cliError: string | null;
    queuedAt: string;
    startedAt: string | null;
    deadlineAt: string | null;
    finishedAt: string | null;
    sessionUrl: string | null;
    turns: number | null;
    /** Calls the permission policy refused; documents older than the count read as 0. */
    permissionDenials: number;
    /** The last heartbeat of the runner on this run; `null` before the first one. */
    lastHeartbeatAt: string | null;
    /** The last tool the agent called, already masked; cleared when a card run closes. */
    lastAction: RunLastAction | null;
    /** The local runner that claimed the run; heartbeat and finish check it. */
    runnerId: string | null;
    /** The runner's name when it claimed the run; `null` on runs claimed before it was kept. */
    runnerName: string | null;
    claimedAt: string | null;
    /** Set by the runner's finish, once, so a repeated finish writes nothing. */
    runnerFinishedAt: string | null;
    /** The runner that claimed the run can write card comments into its session. */
    acceptsMessages: boolean;
    /** Ids of the comments waiting for the session to take them; kept after the run closes. */
    pendingMessages: string[];
    /** Reported by the runner's finish; `null` when no runner said (older runner, fake or cloud). */
    sandboxed: boolean | null;
    /** The Claude session id the runner reported at finish; `null` when no session opened. */
    sessionId: string | null;
    /** Folder under the runner's `worktrees/` kept for a continuation; `null` when it was removed. */
    worktreeId: string | null;
    /** Set on a continuation run; it only goes to the runner that kept the worktree. */
    continuation: RunContinuation | null;
    /** The stage's `verify` when the run was queued; `null` when this run is not gated by one. */
    verify: StageVerify | null;
    /** Set when a runner claims a run with a `verify`; `null` before that and outside runners. */
    verifyGate: StageVerifyGate | null;
    /** The last measurement the runner sent with its own token. */
    verification: StageVerification | null;
    /** How many times the stage already resumed after its deadline. */
    timeoutResumes: number;
    /** The run whose result queued this one; only its runner finish may link a session. */
    previousRunId: string | null;
    /** Why a run that should have continued a session started over. */
    resumeFailure: RunRestartReason | null;
    /** A retry waits until this instant before it starts or is claimed. */
    notBefore: string | null;
    /** Position in its owner's runner queue, written when they reorder it; `null` keeps the release order. */
    queueRank: number | null;
    createdAt: string;
    updatedAt: string;
    deletedAt: string | null;
};

/** What a new run copies from the stage when it is queued: `board.yml` may change later. */
export type NewRun = Pick<
    RunRecord,
    | "kind"
    | "discoveryId"
    | "auditId"
    | "boardId"
    | "cardId"
    | "slug"
    | "stageKey"
    | "command"
    | "agent"
    | "model"
    | "effort"
    | "maxTurns"
    | "branch"
    | "trigger"
    | "triggeredBy"
    | "cycleId"
    | "workBase"
    | "cycleWork"
    | "requestedExecutor"
    | "modelOverride"
    | "verify"
> & {
    continuation?: RunContinuation | null;
    timeoutResumes?: number;
    previousRunId?: string | null;
};

export function newRunDocument(
    run: NewRun,
    now: Date,
    notBefore: Date | null = null
) {
    return {
        ...run,
        executor: null,
        status: "queued" satisfies RunStatus,
        active: true,
        outcome: null,
        endReason: null,
        stoppedBy: null,
        queuedAt: now,
        startedAt: null,
        deadlineAt: null,
        finishedAt: null,
        sessionUrl: null,
        turns: null,
        permissionDenials: 0,
        lastHeartbeatAt: null,
        lastAction: null,
        runnerId: null,
        runnerName: null,
        claimedAt: null,
        runnerFinishedAt: null,
        acceptsMessages: false,
        pendingMessages: [],
        sandboxed: null,
        sessionId: null,
        worktreeId: null,
        continuation: run.continuation ?? null,
        verifyGate: null,
        verification: null,
        timeoutResumes: run.timeoutResumes ?? 0,
        previousRunId: run.previousRunId ?? null,
        resumeFailure: null,
        notBefore,
        tokenHash: null,
        tokenExpiresAt: null,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
    };
}

const asRecord = (value: unknown): Record<string, unknown> =>
    value !== null && typeof value === "object"
        ? (value as Record<string, unknown>)
        : {};

const textOrNull = (value: unknown): string | null =>
    typeof value === "string" && value.length > 0 ? value : null;

const instantOrNull = (value: unknown): string | null =>
    value == null ? null : normalizeFirestoreInstant(value);

function oneOf<T extends string>(
    values: readonly T[],
    value: unknown,
    fallback: T
): T;
function oneOf<T extends string>(
    values: readonly T[],
    value: unknown,
    fallback: null
): T | null;
function oneOf<T extends string>(
    values: readonly T[],
    value: unknown,
    fallback: T | null
): T | null {
    return values.includes(value as T) ? (value as T) : fallback;
}

function toContinuation(value: unknown): RunContinuation | null {
    const continuation = asRecord(value);
    const fromRunId = textOrNull(continuation.fromRunId);
    const runnerId = textOrNull(continuation.runnerId);
    const sessionId = textOrNull(continuation.sessionId);
    const worktreeId = textOrNull(continuation.worktreeId);
    const { number } = continuation;
    if (
        fromRunId === null ||
        runnerId === null ||
        sessionId === null ||
        worktreeId === null ||
        typeof number !== "number" ||
        !Number.isInteger(number) ||
        number < 0
    ) {
        return null;
    }
    return {
        fromRunId,
        runnerId,
        runnerName: textOrNull(continuation.runnerName),
        sessionId,
        worktreeId,
        number,
        reason: oneOf(RUN_RESUME_REASONS, continuation.reason, "turn_limit"),
    };
}

export function toRunPerson(value: unknown): RunPerson | null {
    const person = asRecord(value);
    const userId = textOrNull(person.userId);
    if (userId === null) {
        return null;
    }
    return { userId, login: String(person.login ?? "") };
}

function toLastAction(value: unknown): RunLastAction | null {
    if (typeof value !== "object" || value === null) {
        return null;
    }
    const action = value as Record<string, unknown>;
    const name = textOrNull(action.name);
    const at = instantOrNull(action.at);
    if (
        name === null ||
        at === null ||
        typeof action.detail !== "string" ||
        typeof action.subagent !== "boolean"
    ) {
        return null;
    }
    return { name, detail: action.detail, subagent: action.subagent, at };
}

class RunMapper extends Mapper<RunFirestoreRow, RunRecord> {
    toDTO(row: RunFirestoreRow): RunRecord {
        const { id, ...record } = row;
        const status = oneOf(RUN_STATUSES, record.status, "finished");
        return {
            id,
            kind: oneOf(RUN_KINDS, record.kind, "card"),
            discoveryId: textOrNull(record.discoveryId),
            auditId: textOrNull(record.auditId),
            setupId: textOrNull(record.setupId),
            boardId: String(record.boardId ?? ""),
            cardId: String(record.cardId ?? ""),
            slug: String(record.slug ?? ""),
            stageKey: String(record.stageKey ?? ""),
            command: String(record.command ?? ""),
            agent: textOrNull(record.agent),
            model: record.model as StageConfig["model"],
            effort: record.effort as StageConfig["effort"],
            maxTurns: typeof record.maxTurns === "number" ? record.maxTurns : 0,
            branch: String(record.branch ?? ""),
            trigger: oneOf(RUN_TRIGGERS, record.trigger, "drag"),
            triggeredBy: toRunPerson(record.triggeredBy) ?? {
                userId: "",
                login: "",
            },
            cycleId: textOrNull(record.cycleId),
            workBase: textOrNull(record.workBase),
            cycleWork:
                cycleWorkOpSchema.safeParse(record.cycleWork).data ?? null,
            requestedExecutor: oneOf(
                REQUESTED_EXECUTORS,
                record.requestedExecutor,
                "auto"
            ),
            modelOverride: modelChoiceOrNull(record.modelOverride),
            executor: oneOf(STAGE_EXECUTOR_KINDS, record.executor, null),
            status,
            active: record.active === true,
            outcome: oneOf(STAGE_OUTCOMES, record.outcome, null),
            endReason: oneOf(RUN_END_REASONS, record.endReason, null),
            stoppedBy: toRunPerson(record.stoppedBy),
            cliError: textOrNull(record.cliError),
            queuedAt: normalizeFirestoreInstant(record.queuedAt),
            startedAt: instantOrNull(record.startedAt),
            deadlineAt: instantOrNull(record.deadlineAt),
            finishedAt: instantOrNull(record.finishedAt),
            sessionUrl: textOrNull(record.sessionUrl),
            turns: typeof record.turns === "number" ? record.turns : null,
            permissionDenials:
                typeof record.permissionDenials === "number"
                    ? record.permissionDenials
                    : 0,
            lastHeartbeatAt: instantOrNull(record.lastHeartbeatAt),
            lastAction: toLastAction(record.lastAction),
            runnerId: textOrNull(record.runnerId),
            runnerName: textOrNull(record.runnerName),
            claimedAt: instantOrNull(record.claimedAt),
            runnerFinishedAt: instantOrNull(record.runnerFinishedAt),
            acceptsMessages: record.acceptsMessages === true,
            pendingMessages: Array.isArray(record.pendingMessages)
                ? record.pendingMessages.filter(
                      (item): item is string =>
                          typeof item === "string" && item !== ""
                  )
                : [],
            sandboxed:
                typeof record.sandboxed === "boolean" ? record.sandboxed : null,
            sessionId: textOrNull(record.sessionId),
            worktreeId: textOrNull(record.worktreeId),
            continuation: toContinuation(record.continuation),
            verify: stageVerifyOrNull(record.verify),
            verifyGate: oneOf(STAGE_VERIFY_GATES, record.verifyGate, null),
            verification: verificationOrNull(record.verification),
            timeoutResumes:
                typeof record.timeoutResumes === "number"
                    ? record.timeoutResumes
                    : 0,
            previousRunId: textOrNull(record.previousRunId),
            resumeFailure: oneOf(
                RUN_RESTART_REASONS,
                record.resumeFailure,
                null
            ),
            notBefore: instantOrNull(record.notBefore),
            queueRank:
                typeof record.queueRank === "number" ? record.queueRank : null,
            createdAt: normalizeFirestoreInstant(record.createdAt),
            updatedAt: normalizeFirestoreInstant(record.updatedAt),
            deletedAt: instantOrNull(record.deletedAt),
        };
    }

    /** Runs are written whole by the orchestrator's transactions, never patched through here. */
    toPersistence(
        input: AllOptional<RunRecord> | Record<string, unknown>
    ): AllOptional<Record<string, unknown>> {
        const { id: _id, ...rest } = input as Record<string, unknown>;
        return rest as AllOptional<Record<string, unknown>>;
    }
}

export const runMapper = new RunMapper();

/**
 * The agent token of a run, read apart from `RunRecord` so the hash never travels with the
 * run through the orchestrator or into `RunDTO`.
 */
export type RunTokenState = {
    tokenHash: string | null;
    tokenExpiresAt: string | null;
};

export function toRunTokenState(row: Record<string, unknown>): RunTokenState {
    return {
        tokenHash: textOrNull(row.tokenHash),
        tokenExpiresAt: instantOrNull(row.tokenExpiresAt),
    };
}

export function toRunDTO(run: RunRecord): RunDTO {
    return {
        id: run.id,
        boardId: run.boardId,
        cardId: run.cardId,
        stageKey: run.stageKey,
        command: run.command,
        model: run.model,
        effort: run.effort,
        maxTurns: run.maxTurns,
        branch: run.branch,
        trigger: run.trigger,
        triggeredByLogin: run.triggeredBy.login,
        cycleId: run.cycleId,
        executor: run.executor,
        requestedExecutor: run.requestedExecutor,
        modelOverride: run.modelOverride,
        status: run.status,
        outcome: run.outcome,
        endReason: run.endReason,
        queuedAt: run.queuedAt,
        startedAt: run.startedAt,
        deadlineAt: run.deadlineAt,
        finishedAt: run.finishedAt,
        sandboxed: run.sandboxed,
    };
}

/** What happened to the session on a run the board resumed by itself. */
function resumeOf(run: RunRecord): CardRunDTO["resume"] {
    if (run.resumeFailure !== null) {
        return run.resumeFailure;
    }
    return run.claimedAt !== null &&
        run.continuation !== null &&
        isAutomaticResume(run.continuation.reason)
        ? "continued"
        : null;
}

export function toCardRunDTO(run: RunRecord, attempt: number): CardRunDTO {
    return {
        id: run.id,
        stageKey: run.stageKey,
        command: run.command,
        trigger: run.trigger,
        attempt,
        executor: run.executor,
        requestedExecutor: run.requestedExecutor,
        modelOverride: run.modelOverride,
        status: run.status,
        outcome: run.outcome,
        endReason: run.endReason,
        cliError: run.cliError,
        runnerName: run.runnerName,
        runnerShortId:
            run.runnerId === null ? null : shortRunnerId(run.runnerId),
        queuedAt: run.queuedAt,
        startedAt: run.claimedAt ?? run.startedAt,
        finishedAt: run.finishedAt,
        durationMs: runDurationMs(run),
        turns: run.turns,
        permissionDenials: run.permissionDenials,
        resume: resumeOf(run),
    };
}
