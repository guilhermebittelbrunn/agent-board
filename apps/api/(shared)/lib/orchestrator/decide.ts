import {
    type BoardConfig,
    type CardContinueRefusal,
    type CardDiscard,
    type CardLane,
    type CardLastRun,
    type CardPosition,
    type CardPullRequest,
    type CardRunPhase,
    type CardState,
    type CycleExecutorPlanEntry,
    type CycleItemResult,
    canApproveSpec,
    canRetryStage,
    canRunPrComment,
    cardContinueRefusal,
    cardDiscardRefusal,
    cycleHoldStageKey,
    cycleItemResult,
    discardReasonFromSummary,
    findDiscardStage,
    findPullRequestStage,
    findStageConfig,
    inheritedExecutor,
    isAwaitingApproval,
    isCycleDriving,
    isRetryableFailure,
    plannedExecutor,
    pruneCommentRuns,
    type RequestedExecutor,
    type RunEndReason,
    type RunModelChoice,
    type RunPerson,
    type RunTrigger,
    resolveBranchName,
    resolveRunModel,
    resolveTransition,
    SPEC_STAGE_KEY,
    type StageConfig,
    type StageDispatch,
    type StageExecutorKind,
    type StageOutcome,
    settleUnfixableChecks,
    stageOrderRefusal,
    type TransitionResult,
    truncateRunSummary,
    usageLimitResumeAt,
    waitsForUsageLimit,
    workBaseOf,
} from "@repo/kanban-contract";
import type { BoardDTO, BoardStageSettingsDTO } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import {
    type CardRecord,
    discardDocument,
    pullRequestDocument,
} from "@/(shared)/mappers/card.mapper";
import type { CycleRecord } from "@/(shared)/mappers/cycle.mapper";
import type {
    NewRun,
    RunContinuation,
    RunRecord,
} from "@/(shared)/mappers/run.mapper";

export type OrchestratorRefusal = { ok: false; code: string; status: number };

const refuse = (code: string, status: number): OrchestratorRefusal => ({
    ok: false,
    code,
    status,
});

export type TriggerDecision =
    | OrchestratorRefusal
    | {
          ok: true;
          stage: StageConfig;
          branch: string;
          trigger: RunTrigger;
          resetReworkLoops: boolean;
      };

function branchOf(card: CardRecord, config: BoardConfig): string | null {
    if (card.branch !== null) {
        return card.branch;
    }
    try {
        return resolveBranchName(config, card.slug);
    } catch {
        return null;
    }
}

/**
 * Whether a person may start `stageKey` on this card, and what kind of start it is. The
 * kind is decided here, never taken from the request: entering a stage from elsewhere is a
 * drag, the same stage while the board waits for approval is an approval, and anything else
 * on the same stage runs it again.
 */
export function decideTrigger(
    card: CardRecord,
    stageKey: string,
    config: BoardConfig,
    options: { skipReadiness?: boolean; enforceOrder?: boolean } = {}
): TriggerDecision {
    const stage = findStageConfig(config, stageKey);
    if (stage === undefined) {
        return refuse("CARD_STAGE_NOT_FOUND", HTTP_STATUS.UNPROCESSABLE_ENTITY);
    }
    // The spec stage only runs on a draft, and a draft only leaves Drafts by approval.
    const isSpecStage = stage.key === SPEC_STAGE_KEY;
    if (isSpecStage !== (card.lane === "drafts")) {
        return isSpecStage
            ? refuse("CARD_STAGE_NOT_FOUND", HTTP_STATUS.UNPROCESSABLE_ENTITY)
            : refuse("CARD_DRAFT_NOT_APPROVED", HTTP_STATUS.CONFLICT);
    }
    if (card.lane === "tasks" && !card.ready && !options.skipReadiness) {
        return refuse("CARD_NOT_READY", HTTP_STATUS.CONFLICT);
    }
    if (
        options.enforceOrder &&
        stageOrderRefusal(card, { lane: "stage", stageKey }, config) !== null
    ) {
        return refuse("CARD_STAGE_OUT_OF_ORDER", HTTP_STATUS.CONFLICT);
    }
    const branch = branchOf(card, config);
    if (branch === null) {
        return refuse("CARD_BRANCH_INVALID", HTTP_STATUS.UNPROCESSABLE_ENTITY);
    }

    const inStageLane = card.lane === "stage" || card.lane === "drafts";
    const sameStage = inStageLane && card.stageKey === stageKey;
    let trigger: RunTrigger = "drag";
    if (sameStage) {
        trigger = isAwaitingApproval(card) ? "approve" : "rerun";
    }
    return {
        ok: true,
        stage,
        branch,
        trigger,
        resetReworkLoops: !inStageLane,
    };
}

/**
 * `command` replaces the stage command, as the pull request comment command does; the
 * `board.yml` names no agent for it, so the run has none either.
 */
export function newRunFor(input: {
    card: Pick<CardRecord, "id" | "boardId" | "slug"> &
        Partial<Pick<CardRecord, "discard" | "cycleWork">>;
    stage: StageConfig;
    config: BoardConfig;
    branch: string;
    trigger: RunTrigger;
    by: RunPerson;
    cycleId: string | null;
    requestedExecutor: RequestedExecutor;
    modelChoice?: Partial<RunModelChoice> | null;
    command?: string;
    continuation?: RunContinuation | null;
    timeoutResumes?: number;
    previousRunId?: string | null;
}): NewRun {
    const { card, stage } = input;
    const chosen = resolveRunModel(stage, input.modelChoice);
    return {
        kind: "card",
        discoveryId: null,
        auditId: null,
        boardId: card.boardId,
        cardId: card.id,
        slug: card.slug,
        stageKey: stage.key,
        command: input.command ?? stage.command,
        agent: input.command === undefined ? (stage.agent ?? null) : null,
        model: chosen.model,
        effort: chosen.effort,
        modelOverride: chosen.override,
        maxTurns: input.config.limits.maxTurnsPerStage,
        branch: input.branch,
        trigger: input.trigger,
        triggeredBy: input.by,
        cycleId: input.cycleId,
        workBase: workBaseOf(card),
        requestedExecutor: input.requestedExecutor,
        verify: gatesOnVerify(input) ? (stage.verify ?? null) : null,
        continuation: input.continuation ?? null,
        timeoutResumes: input.timeoutResumes ?? 0,
        previousRunId: input.previousRunId ?? null,
    };
}

/** Only the stage's own command is measured: a pull request command and the discard record are not. */
const gatesOnVerify = (input: {
    command?: string;
    trigger: RunTrigger;
    card: Partial<Pick<CardRecord, "discard">>;
}): boolean =>
    input.command === undefined &&
    input.trigger !== "discard" &&
    input.card.discard?.pending !== true;

/** The executor the run that follows a result asks for: the cycle's plan inside a cycle, the inheritance rule outside it. */
export function nextRequestedExecutor(input: {
    trigger: NonNullable<CompletionPlan["next"]>["trigger"];
    stageKey: string;
    previous: RequestedExecutor;
    cyclePlan: readonly CycleExecutorPlanEntry[] | null;
}): RequestedExecutor {
    return input.cyclePlan === null
        ? inheritedExecutor(input.trigger, input.previous)
        : plannedExecutor(input.cyclePlan, input.stageKey);
}

export type TriggerPlan =
    | OrchestratorRefusal
    | { ok: true; run: NewRun; card: Record<string, unknown> };

function discardTriggerRefusal(
    card: CardRecord,
    input: { trigger?: RunTrigger; stageKey: string; discard?: CardDiscard }
): OrchestratorRefusal | null {
    if (input.trigger === "discard") {
        const refusal = cardDiscardRefusal(card);
        return refusal !== null || input.discard === undefined
            ? refuse(refusal ?? "CARD_NOT_DISCARDABLE", HTTP_STATUS.CONFLICT)
            : null;
    }
    return card.lane === "discarded" ||
        (card.discard?.pending === true && card.stageKey !== input.stageKey)
        ? refuse("CARD_ALREADY_DISCARDED", HTTP_STATUS.CONFLICT)
        : null;
}

/** A card someone already dragged into the stage would otherwise run it a second time. */
function dependencyTriggerRefusal(
    card: CardRecord,
    input: { trigger?: RunTrigger; by: RunPerson }
): OrchestratorRefusal | null {
    const stale =
        input.trigger === "dependency" &&
        (card.lane !== "tasks" ||
            card.startOnRelease?.userId !== input.by.userId);
    return stale ? refuse("CARD_NOT_READY", HTTP_STATUS.CONFLICT) : null;
}

const CONTINUE_REFUSAL_CODE: Record<CardContinueRefusal, string> = {
    not_continuable: "CARD_CONTINUE_UNAVAILABLE",
    limit_reached: "CARD_CONTINUE_LIMIT_REACHED",
    expired: "CARD_CONTINUE_EXPIRED",
};

/** The code `POST /continue` answers with when the card cannot continue its stage. */
export const continueRefusalCode = (refusal: CardContinueRefusal): string =>
    CONTINUE_REFUSAL_CODE[refusal];

/**
 * A continuation resumes the session `previous` left on a runner. It repeats the card's
 * checks inside the transaction, because the card may have changed since the route read it.
 */
export function planContinue(
    card: CardRecord | null,
    input: {
        previous: RunRecord;
        config: BoardConfig;
        by: RunPerson;
        now: Date;
    }
): TriggerPlan {
    if (card === null) {
        return refuse("CARD_NOT_FOUND", HTTP_STATUS.NOT_FOUND);
    }
    if (card.activeRunId !== null) {
        return refuse("CARD_RUN_ACTIVE", HTTP_STATUS.CONFLICT);
    }
    const refusal = cardContinueRefusal(card, input.now);
    if (refusal !== null) {
        return refuse(continueRefusalCode(refusal), HTTP_STATUS.CONFLICT);
    }
    const { previous } = input;
    if (
        card.lastRun?.id !== previous.id ||
        previous.sessionId === null ||
        previous.worktreeId === null ||
        previous.runnerId === null
    ) {
        return refuse("CARD_CONTINUE_UNAVAILABLE", HTTP_STATUS.CONFLICT);
    }
    const stage = findStageConfig(input.config, previous.stageKey);
    if (stage === undefined) {
        return refuse("CARD_STAGE_NOT_FOUND", HTTP_STATUS.UNPROCESSABLE_ENTITY);
    }
    return {
        ok: true,
        run: {
            ...newRunFor({
                card,
                stage,
                config: input.config,
                branch: previous.branch,
                trigger: "continue",
                by: input.by,
                cycleId: null,
                requestedExecutor: "local",
                modelChoice: previous.modelOverride,
                command:
                    previous.command === stage.command
                        ? undefined
                        : previous.command,
            }),
            continuation: {
                fromRunId: previous.id,
                runnerId: previous.runnerId,
                runnerName: previous.runnerName,
                sessionId: previous.sessionId,
                worktreeId: previous.worktreeId,
                number: (card.lastRun.continuation?.continuations ?? 0) + 1,
                reason: "turn_limit",
            },
        },
        card: {
            state: "queued",
            pendingAsk: null,
            cycleId: null,
            retries: 0,
            updatedAt: input.now,
        },
    };
}

/**
 * The stage order binds only the moves a person makes: the board's own starts (cycle, answer,
 * pull request, discard record) already follow it or skip stages on purpose.
 */
const isPersonMove = (trigger: RunTrigger | undefined): boolean =>
    trigger === undefined || trigger === "drag";

function draftFeedbackRefusal(
    card: CardRecord,
    input: {
        trigger?: RunTrigger;
        feedback?: string | null;
        withPictures?: boolean;
    }
): OrchestratorRefusal | null {
    if (
        isPersonMove(input.trigger) &&
        canApproveSpec(card) &&
        !(input.feedback || input.withPictures)
    ) {
        return refuse(
            "CARD_DRAFT_FEEDBACK_REQUIRED",
            HTTP_STATUS.UNPROCESSABLE_ENTITY
        );
    }
    return null;
}

const CYCLE_TRIGGERS: ReadonlySet<RunTrigger> = new Set([
    "cycle",
    "cycle_conflict",
    "cycle_gate",
]);

/**
 * Any start that is not the cycle's own takes the card out of the cycle: a person who acts on
 * the card takes it back.
 */
const cycleIdAfter = (input: {
    trigger?: RunTrigger;
    cycleId?: string;
}): string | null =>
    input.trigger && CYCLE_TRIGGERS.has(input.trigger)
        ? (input.cycleId ?? null)
        : null;

/**
 * What the trigger transaction writes, decided on the card it read. Questions still open
 * from an earlier run are dropped: the new run supersedes them, the way a new `ask` does,
 * and they stay on the timeline unanswered.
 */
export function planTrigger(
    card: CardRecord | null,
    input: {
        stageKey: string;
        config: BoardConfig;
        by: RunPerson;
        now: Date;
        trigger?: RunTrigger;
        cycleId?: string;
        /** Replaces the stage's command on a run the cycle starts to fix a task. */
        command?: string;
        requestedExecutor?: RequestedExecutor;
        modelChoice?: Partial<RunModelChoice> | null;
        /** What the person asked to change; a finished spec draft only runs again with it. */
        feedback?: string | null;
        /** The request also came as pictures, which count without a text. */
        withPictures?: boolean;
        /** Set with the `discard` trigger: what the card records while its record stage runs. */
        discard?: CardDiscard;
    }
): TriggerPlan {
    if (card === null) {
        return refuse("CARD_NOT_FOUND", HTTP_STATUS.NOT_FOUND);
    }
    const discarding = input.trigger === "discard";
    const refusedUpFront =
        discardTriggerRefusal(card, input) ??
        dependencyTriggerRefusal(card, input);
    if (refusedUpFront !== null) {
        return refusedUpFront;
    }
    if (card.activeRunId !== null) {
        return refuse("CARD_RUN_ACTIVE", HTTP_STATUS.CONFLICT);
    }
    const decision = decideTrigger(card, input.stageKey, input.config, {
        skipReadiness: discarding,
        enforceOrder: isPersonMove(input.trigger),
    });
    if (!decision.ok) {
        return decision;
    }
    const feedbackRefusal = draftFeedbackRefusal(card, input);
    if (feedbackRefusal !== null) {
        return feedbackRefusal;
    }
    const prRun = planPullRequestRun(
        card,
        decision.stage,
        input.trigger,
        input.now
    );
    if (isPullRequestTrigger(input.trigger) && prRun === null) {
        return refuse("CARD_NOT_IN_PULL_REQUEST_STAGE", HTTP_STATUS.CONFLICT);
    }
    const cycleId = cycleIdAfter(input);
    return {
        ok: true,
        run: newRunFor({
            card,
            stage: decision.stage,
            config: input.config,
            branch: decision.branch,
            trigger: input.trigger ?? decision.trigger,
            by: input.by,
            cycleId,
            command: prRun?.command ?? input.command,
            requestedExecutor: input.requestedExecutor ?? "auto",
            modelChoice: input.modelChoice,
        }),
        card: {
            lane: decision.stage.key === SPEC_STAGE_KEY ? "drafts" : "stage",
            stageKey: decision.stage.key,
            doneBySync: false,
            state: "queued",
            branch: decision.branch,
            pendingAsk: null,
            cycleId,
            movedAt: input.now,
            movedByUserId: input.by.userId,
            updatedAt: input.now,
            retries: 0,
            startOnRelease: null,
            ...(decision.resetReworkLoops ? { reworkLoops: 0 } : {}),
            ...(prRun?.pullRequest === undefined
                ? {}
                : { pullRequest: pullRequestDocument(prRun.pullRequest) }),
            ...(input.discard === undefined
                ? {}
                : { discard: discardDocument(input.discard) }),
        },
    };
}

const isPullRequestTrigger = (trigger: RunTrigger | undefined): boolean =>
    trigger === "pr_comment" ||
    trigger === "pr_conflict" ||
    trigger === "pr_checks";

function planPullRequestRun(
    card: CardRecord,
    stage: StageConfig,
    trigger: RunTrigger | undefined,
    now: Date
): { command: string; pullRequest?: CardPullRequest } | null {
    if (trigger === "pr_comment") {
        return planPrCommentRun(card, stage, now);
    }
    if (trigger === "pr_checks") {
        return planPrChecksRun(card, stage);
    }
    return trigger === "pr_conflict" ? planPrConflictRun(card, stage) : null;
}

/** The board already marked the head when it claimed the attempt, so the plan leaves the pull request as it is. */
function planPrChecksRun(
    card: CardRecord,
    stage: StageConfig
): { command: string } | null {
    if (
        stage.pullRequest === undefined ||
        stage.onChecksFailed === undefined ||
        card.lane !== "stage" ||
        card.stageKey !== stage.key ||
        card.pullRequest?.state !== "open"
    ) {
        return null;
    }
    return { command: stage.onChecksFailed };
}

/**
 * The conflict command is not a comment run: it does not count against the hourly limit. Its head
 * is marked whoever started it, so the automatic resolution never runs again on a head a person
 * already tried.
 */
function planPrConflictRun(
    card: CardRecord,
    stage: StageConfig
): { command: string; pullRequest: CardPullRequest } | null {
    const { pullRequest } = card;
    if (
        stage.pullRequest === undefined ||
        stage.onConflict === undefined ||
        card.lane !== "stage" ||
        card.stageKey !== stage.key ||
        pullRequest?.state !== "open"
    ) {
        return null;
    }
    return {
        command: stage.onConflict,
        pullRequest: {
            ...pullRequest,
            conflictAttemptSha: pullRequest.headSha,
        },
    };
}

/** The pull request after one more comment run starts now: counted, nothing left waiting. */
function countCommentRun(
    pullRequest: CardPullRequest,
    now: Date
): CardPullRequest {
    return {
        ...pullRequest,
        commentRunsAt: [
            ...pruneCommentRuns(pullRequest.commentRunsAt, now),
            now.toISOString(),
        ],
        unhandledCommentAt: null,
    };
}

/**
 * The comment command only runs on the card's own stage while its pull request is open;
 * the hourly limit is checked by the caller, before it decides to run instead of waiting.
 */
function planPrCommentRun(
    card: CardRecord,
    stage: StageConfig,
    now: Date
): { command: string; pullRequest: CardPullRequest } | null {
    if (
        stage.pullRequest === undefined ||
        stage.onPrComment === undefined ||
        card.lane !== "stage" ||
        card.stageKey !== stage.key ||
        card.pullRequest?.state !== "open"
    ) {
        return null;
    }
    return {
        command: stage.onPrComment,
        pullRequest: countCommentRun(card.pullRequest, now),
    };
}

/**
 * A comment that arrived while a run of the pull request stage was live is answered when
 * that run ends, if the hourly limit still allows it.
 */
function prCommentFollowUp(
    card: Pick<CardRecord, "pullRequest">,
    stage: StageConfig,
    config: BoardConfig,
    now: Date
): { command: string; pullRequest: CardPullRequest } | null {
    const { pullRequest } = card;
    if (
        stage.pullRequest === undefined ||
        stage.onPrComment === undefined ||
        pullRequest === null ||
        pullRequest.state !== "open" ||
        pullRequest.unhandledCommentAt === null ||
        !canRunPrComment(
            pullRequest.commentRunsAt,
            now,
            config.limits.maxPrCommentRunsPerHour
        )
    ) {
        return null;
    }
    return {
        command: stage.onPrComment,
        pullRequest: countCommentRun(pullRequest, now),
    };
}

export type CompletionPlan = {
    card: {
        lane: CardLane;
        stageKey: string | null;
        state: CardState;
        reworkLoops: number;
        retries: number;
        pullRequest?: CardPullRequest;
        discard?: CardDiscard;
    };
    /** How the result changed the card's discard: it started waiting on the record stage, or finished. */
    discard?: "started" | "finished";
    next: {
        stage: StageConfig;
        trigger:
            | "transition"
            | "pr_comment"
            | "retry"
            | "usage_limit"
            | "discard";
        command?: string;
    } | null;
    /** When the next run may start, for a wait the plan decides itself. */
    resumeAt?: Date | null;
    /** How the card's cycle item ended with this result; `null` outside a cycle or while it goes on. */
    cycleItem: CycleItemResult | null;
};

/**
 * A spec draft never moves on its own: it waits for a person to answer or approve. A rework
 * has no earlier stage to go back to, so it stops the draft like a failure, until run again.
 */
function specDraftStateAfter(outcome: StageOutcome): CardState {
    if (outcome === "success") {
        return "idle";
    }
    return outcome === "needs_input" ? "waiting_input" : "failed";
}

type CompletionCycle = Pick<CycleRecord, "status" | "options" | "branch">;

/**
 * Inside a cycle that is no longer running nothing new starts: the card stays on the stage
 * that just ended, idle after a success, waiting for a person otherwise.
 */
function haltedByCycle(
    position: CardPosition,
    run: Pick<RunRecord, "stageKey">,
    outcome: StageOutcome
): CardPosition {
    return {
        stageKey: run.stageKey,
        state: outcome === "success" ? "idle" : "waiting_input",
        reworkLoops: position.reworkLoops,
        retries: position.retries,
    };
}

/**
 * A running cycle skips approvals and holds the card on the stage its `until` names. With its own
 * branch every card goes through the pull request stage, which is how it gets integrated.
 */
function cycleTransition(
    cycle: CompletionCycle | null,
    config: BoardConfig
): { cycle?: { holdStageKey: string | null } } {
    if (cycle === null || !isCycleDriving(cycle.status)) {
        return {};
    }
    return {
        cycle: {
            holdStageKey: cycle.branch
                ? null
                : cycleHoldStageKey(config, cycle.options.until),
        },
    };
}

function withCycleItem(
    plan: Omit<CompletionPlan, "cycleItem">,
    cycle: CompletionCycle | null,
    halted: boolean
): CompletionPlan {
    if (cycle === null) {
        return { ...plan, cycleItem: null };
    }
    const result = cycleItemResult(plan.card, plan.next !== null);
    return {
        ...plan,
        cycleItem: halted && result !== null ? "stopped" : result,
    };
}

/** The spec draft repeats a failed round like any stage, but never moves on its own. */
function planSpecCompletion(
    input: {
        card: Pick<CardRecord, "reworkLoops" | "retries">;
        outcome: StageOutcome;
        config: BoardConfig;
        cycle?: CompletionCycle | null;
    },
    retryable: boolean
): CompletionPlan {
    const { card, config } = input;
    const cycle = input.cycle ?? null;
    const specStage = findStageConfig(config, SPEC_STAGE_KEY);
    if (
        retryable &&
        specStage !== undefined &&
        canRetryStage(card.retries, config)
    ) {
        return withCycleItem(
            {
                card: {
                    lane: "drafts",
                    stageKey: SPEC_STAGE_KEY,
                    state: "queued",
                    reworkLoops: card.reworkLoops,
                    retries: card.retries + 1,
                },
                next: { stage: specStage, trigger: "retry" },
            },
            cycle,
            false
        );
    }
    return withCycleItem(
        {
            card: {
                lane: "drafts",
                stageKey: SPEC_STAGE_KEY,
                state: specDraftStateAfter(input.outcome),
                reworkLoops: card.reworkLoops,
                retries: input.outcome === "failed" ? card.retries : 0,
            },
            next: null,
        },
        cycle,
        false
    );
}

/** The same stage again after the reset; the retry count stays and a spec draft stays in Drafts. */
function planUsageLimitWait(
    input: {
        card: Pick<CardRecord, "reworkLoops" | "retries">;
        run: Pick<RunRecord, "stageKey"> & Partial<Pick<RunRecord, "command">>;
        usageResetAt?: string | null;
        now: Date;
    },
    stage: StageConfig,
    cycle: CompletionCycle | null
): CompletionPlan {
    const { card, run } = input;
    const sameCommand =
        run.command === undefined || run.command === stage.command;
    return withCycleItem(
        {
            card: {
                lane: run.stageKey === SPEC_STAGE_KEY ? "drafts" : "stage",
                stageKey: run.stageKey,
                state: "queued",
                reworkLoops: card.reworkLoops,
                retries: card.retries,
            },
            next: sameCommand
                ? { stage, trigger: "usage_limit" }
                : { stage, trigger: "usage_limit", command: run.command },
            resumeAt: usageLimitResumeAt(input.usageResetAt ?? null, input.now),
        },
        cycle,
        false
    );
}

/** A stage whose key left board.yml fails the card instead of throwing. */
function planUnknownStage(
    card: Pick<CardRecord, "reworkLoops" | "retries">,
    stageKey: string,
    cycle: CompletionCycle | null
): CompletionPlan {
    return withCycleItem(
        {
            card: {
                lane: "stage",
                stageKey,
                state: "failed",
                reworkLoops: card.reworkLoops,
                retries: card.retries,
            },
            next: null,
        },
        cycle,
        false
    );
}

const startsNothingInCycle = (
    cycle: CompletionCycle | null,
    resolved: CardPosition
): boolean =>
    cycle !== null &&
    !isCycleDriving(cycle.status) &&
    resolved.state === "queued";

/** A pull request comment that waited for the run to end starts its own run on the same stage. */
function planCommentFollowUp(input: {
    card: Pick<CardRecord, "pullRequest">;
    position: CardPosition;
    run: Pick<RunRecord, "stageKey">;
    config: BoardConfig;
    now: Date;
    cycle: CompletionCycle | null;
    halted: boolean;
}): CompletionPlan | null {
    const { card, position, run, config } = input;
    const ranStage = config.stages.find((stage) => stage.key === run.stageKey);
    const settled =
        position.stageKey === run.stageKey &&
        (position.state === "idle" || position.state === "failed");
    if (!settled || ranStage === undefined) {
        return null;
    }
    const followUp = prCommentFollowUp(card, ranStage, config, input.now);
    if (followUp === null) {
        return null;
    }
    return withCycleItem(
        {
            card: {
                lane: "stage",
                stageKey: run.stageKey,
                state: "queued",
                reworkLoops: position.reworkLoops,
                retries: 0,
                pullRequest: followUp.pullRequest,
            },
            next: {
                stage: ranStage,
                trigger: "pr_comment",
                command: followUp.command,
            },
        },
        input.cycle,
        input.halted
    );
}

/**
 * A retry repeats the command that failed: a `/mediate` run started by a pull request comment
 * runs `/mediate` again, not the stage's own command.
 */
function nextRunAfter(
    run: Pick<RunRecord, "stageKey"> & Partial<Pick<RunRecord, "command">>,
    nextStage: StageConfig,
    nextStageKey: string
): NonNullable<CompletionPlan["next"]> {
    if (nextStageKey !== run.stageKey) {
        return { stage: nextStage, trigger: "transition" };
    }
    return run.command === undefined || run.command === nextStage.command
        ? { stage: nextStage, trigger: "retry" }
        : { stage: nextStage, trigger: "retry", command: run.command };
}

function settledByUnfixableChecks(
    input: {
        card: Pick<CardRecord, "pullRequest">;
        run: Pick<RunRecord, "stageKey">;
        checksUnfixable?: boolean;
    },
    positionStageKey: string | null
): CardPullRequest | null {
    const { pullRequest } = input.card;
    return input.checksUnfixable === true &&
        pullRequest !== null &&
        pullRequest.headSha ===
            (pullRequest.checksAttemptSha ?? pullRequest.headSha) &&
        positionStageKey === input.run.stageKey
        ? settleUnfixableChecks(pullRequest)
        : null;
}

function planUsageWaitIfAny(
    input: Parameters<typeof planUsageLimitWait>[0] & {
        run: Pick<RunRecord, "stageKey"> & Partial<Pick<RunRecord, "trigger">>;
        outcome: StageOutcome;
        endReason: RunEndReason;
        usageResetAt?: string | null;
        config: BoardConfig;
        now: Date;
    },
    cycleStartsRuns: boolean,
    cycle: CompletionCycle | null
): CompletionPlan | null {
    const usageStage = findStageConfig(input.config, input.run.stageKey);
    if (
        cycleStartsRuns &&
        usageStage !== undefined &&
        input.outcome === "failed" &&
        input.endReason === "usage_limited" &&
        waitsForUsageLimit({
            resetAt: input.usageResetAt ?? null,
            now: input.now,
            previousTrigger: input.run.trigger,
        })
    ) {
        return planUsageLimitWait(input, usageStage, cycle);
    }
    return null;
}

/**
 * Where a stage result takes the card. This is the only caller of `resolveTransition` in
 * the API: an agent's report, a timeout and a failed dispatch all come through here.
 */
export function planCompletion(
    input: Parameters<typeof planStageCompletion>[0]
): CompletionPlan {
    const plan = planStageCompletion(input);
    const built =
        input.cycle?.branch &&
        plan.cycleItem === "done" &&
        input.outcome === "success" &&
        findPullRequestStage(input.config)?.key === input.run.stageKey;
    return built ? { ...plan, cycleItem: "integrating" } : plan;
}

function planStageCompletion(input: {
    card: Pick<
        CardRecord,
        "state" | "reworkLoops" | "retries" | "pullRequest"
    > &
        Partial<Pick<CardRecord, "discard">>;
    run: Pick<RunRecord, "stageKey"> &
        Partial<Pick<RunRecord, "id" | "command" | "trigger">>;
    outcome: StageOutcome;
    endReason: RunEndReason;
    /** The agent's report, whose first line becomes the reason of a discard it decides. */
    summary?: string | null;
    /** The failure is final even when its reason would be retried. */
    noRetry?: boolean;
    usageResetAt?: string | null;
    /** A checks run that found nothing to fix; it gives its attempt back. */
    checksUnfixable?: boolean;
    config: BoardConfig;
    stageSettings: BoardStageSettingsDTO;
    now: Date;
    cycle?: CompletionCycle | null;
}): CompletionPlan {
    const { card, run, config } = input;
    const cycle = input.cycle ?? null;
    const cycleStartsRuns = cycle === null || isCycleDriving(cycle.status);
    const retryable =
        cycleStartsRuns &&
        input.noRetry !== true &&
        run.trigger !== "continue" &&
        isRetryableFailure(input.outcome, input.endReason);
    const usageWait = planUsageWaitIfAny(input, cycleStartsRuns, cycle);
    if (usageWait !== null) {
        return usageWait;
    }
    if (run.stageKey === SPEC_STAGE_KEY) {
        return planSpecCompletion(input, retryable);
    }
    if (!config.stages.some((stage) => stage.key === run.stageKey)) {
        return planUnknownStage(card, run.stageKey, cycle);
    }

    const resolved = resolveTransition({
        config,
        current: {
            stageKey: run.stageKey,
            state: card.state,
            reworkLoops: card.reworkLoops,
            retries: card.retries,
        },
        outcome: input.outcome,
        retryable,
        discarding: card.discard?.pending === true,
        approvalGateEnabled:
            input.stageSettings[run.stageKey]?.approvalGate ?? false,
        ...cycleTransition(cycle, config),
    });
    if (resolved.discard !== undefined) {
        return planDiscardCompletion(input, resolved, resolved.discard, cycle);
    }
    const halted = startsNothingInCycle(cycle, resolved);
    const position = halted
        ? haltedByCycle(resolved, run, input.outcome)
        : resolved;

    const followUp = planCommentFollowUp({
        card,
        position,
        run,
        config,
        now: input.now,
        cycle,
        halted,
    });
    if (followUp !== null) {
        return followUp;
    }

    if (position.stageKey === null) {
        return withCycleItem(
            {
                card: {
                    lane: "done",
                    stageKey: null,
                    state: "idle",
                    reworkLoops: position.reworkLoops,
                    retries: position.retries,
                },
                next: null,
            },
            cycle,
            halted
        );
    }
    const nextStage =
        position.state === "queued"
            ? config.stages.find((stage) => stage.key === position.stageKey)
            : undefined;
    const unfixableSettled = settledByUnfixableChecks(input, position.stageKey);
    return withCycleItem(
        {
            card: {
                lane: "stage",
                stageKey: position.stageKey,
                state: position.state,
                reworkLoops: position.reworkLoops,
                retries: position.retries,
                ...(unfixableSettled === null
                    ? {}
                    : { pullRequest: unfixableSettled }),
            },
            next:
                nextStage === undefined
                    ? null
                    : nextRunAfter(run, nextStage, position.stageKey),
        },
        cycle,
        halted
    );
}

/**
 * A discard leaves the cycle (the item ends as stopped, the others go on) and its record
 * stage runs outside it, so nothing here depends on whether the cycle is still driving.
 */
function planDiscardCompletion(
    input: {
        card: Pick<CardRecord, "reworkLoops"> &
            Partial<Pick<CardRecord, "discard">>;
        run: Pick<RunRecord, "stageKey"> & Partial<Pick<RunRecord, "id">>;
        summary?: string | null;
        config: BoardConfig;
        now: Date;
    },
    resolved: TransitionResult,
    kind: "pending" | "final",
    cycle: CompletionCycle | null
): CompletionPlan {
    const { card, run, config } = input;
    const existing = card.discard ?? null;
    const base: CardDiscard = existing ?? {
        reason: discardReasonFromSummary(input.summary ?? ""),
        stageKey: run.stageKey,
        by: { kind: "agent", runId: run.id ?? "", stageKey: run.stageKey },
        at: input.now.toISOString(),
        pending: true,
        recorded: null,
    };
    const cycleItem = cycle === null ? null : "stopped";
    if (kind === "final") {
        return {
            card: {
                lane: "discarded",
                stageKey: null,
                state: "idle",
                reworkLoops: resolved.reworkLoops,
                retries: 0,
                discard: {
                    ...base,
                    pending: false,
                    recorded: existing?.pending === true ? true : null,
                },
            },
            discard: "finished",
            next: null,
            cycleItem,
        };
    }
    const via = findDiscardStage(config);
    const queued = resolved.state === "queued" && via !== undefined;
    return {
        card: {
            lane: "stage",
            stageKey: resolved.stageKey,
            state: resolved.state,
            reworkLoops: resolved.reworkLoops,
            retries: resolved.retries,
            discard: { ...base, pending: true, recorded: null },
        },
        discard: existing === null ? "started" : undefined,
        next: queued ? { stage: via, trigger: "discard" } : null,
        cycleItem,
    };
}

export type RunClose = {
    status: "finished" | "stopped";
    outcome: StageOutcome | null;
    endReason: RunEndReason;
    stoppedBy: RunPerson | null;
    /** The reset time the CLI reported with a usage limit; kept on the run document. */
    usageResetAt?: Date | null;
    /** The error Claude Code reported; kept on the run document. */
    cliError?: string | null;
};

export function lastRunOf(
    run: Pick<RunRecord, "id" | "stageKey"> &
        Partial<Pick<RunRecord, "executor" | "triggeredBy">>,
    close: RunClose,
    finishedAt: Date,
    summary: string | null = null
): Omit<CardLastRun, "finishedAt"> & { finishedAt: Date } {
    return {
        id: run.id,
        stageKey: run.stageKey,
        status: close.status,
        outcome: close.outcome,
        endReason: close.endReason,
        stoppedByLogin: close.stoppedBy?.login ?? null,
        finishedAt,
        summary: summary === null ? null : truncateRunSummary(summary),
        cliError: close.cliError ?? null,
        executor: run.executor ?? null,
        triggeredBy: run.triggeredBy ?? null,
    };
}

const byQueueOrder = (left: RunRecord, right: RunRecord): number =>
    left.queuedAt.localeCompare(right.queuedAt) ||
    left.id.localeCompare(right.id);

const isWaiting = (run: Pick<RunRecord, "notBefore">, now: Date): boolean =>
    run.notBefore !== null && Date.parse(run.notBefore) > now.getTime();

/**
 * The queued runs that may start now. The limit of a stage counts running cards only, so a
 * queued card already sits in its column and starts as soon as a slot frees up. A retry still
 * inside its wait starts only when `startsEarly` says its executor waits for the time itself,
 * as a local runner does: then no board read is needed for it to go on.
 */
export function pickPromotions(
    runs: RunRecord[],
    stageSettings: BoardStageSettingsDTO,
    options: {
        now?: Date;
        startsEarly?: (run: RunRecord) => boolean;
        /** A paused board promotes nothing; its runs wait in the queue until it resumes. */
        paused?: boolean;
        /** The paused cycle's queued runs wait; its running ones still count against the limit. */
        heldCycleId?: string | null;
    } = {}
): RunRecord[] {
    const {
        now = new Date(),
        startsEarly,
        paused = false,
        heldCycleId = null,
    } = options;
    if (paused) {
        return [];
    }
    const live = runs.filter((run) => run.active);
    const promoted: RunRecord[] = [];
    const stageKeys = new Set(live.map((run) => run.stageKey));
    for (const stageKey of stageKeys) {
        const inStage = live.filter((run) => run.stageKey === stageKey);
        const running = inStage.filter((run) => run.status === "running");
        const queued = inStage
            .filter(
                (run) =>
                    run.status === "queued" &&
                    (heldCycleId === null || run.cycleId !== heldCycleId) &&
                    (!isWaiting(run, now) || startsEarly?.(run) === true)
            )
            .sort(byQueueOrder);
        const limit = stageSettings[stageKey]?.wipLimit ?? null;
        const slots =
            limit === null
                ? queued.length
                : Math.max(0, limit - running.length);
        promoted.push(...queued.slice(0, slots));
    }
    return promoted.sort(byQueueOrder);
}

/** A local run nobody claimed has no deadline to miss: its stage time counts from the claim. */
export function findExpired(runs: RunRecord[], now: Date): RunRecord[] {
    return runs.filter(
        (run) =>
            run.active &&
            run.status === "running" &&
            !(run.executor === "local" && run.runnerId === null) &&
            run.deadlineAt !== null &&
            Date.parse(run.deadlineAt) <= now.getTime()
    );
}

/** A retry promoted before its time counts the stage timeout from when it may start. */
export function startOf(run: Pick<RunRecord, "notBefore">, now: Date): Date {
    return isWaiting(run, now) ? new Date(run.notBefore as string) : now;
}

export function deadlineFor(startedAt: Date, config: BoardConfig): Date {
    const MS_PER_MINUTE = 60_000;
    return new Date(
        startedAt.getTime() + config.limits.stageTimeoutMinutes * MS_PER_MINUTE
    );
}

/**
 * What the card shows for a run that just started: a local run waits for a runner to claim it;
 * the board's own executor and the cloud session are already on it.
 */
export function promotedPhase(
    executor: StageExecutorKind | null
): CardRunPhase {
    return executor === "fake" || executor === "cloud"
        ? "running"
        : "waiting_runner";
}

export function toStageDispatch(
    run: RunRecord,
    board: Pick<BoardDTO, "repository" | "config">
): StageDispatch {
    return {
        runId: run.id,
        kind: run.kind,
        boardId: run.boardId,
        cardId: run.cardId,
        slug: run.slug,
        stageKey: run.stageKey,
        command: run.command,
        agent: run.agent,
        model: run.model,
        effort: run.effort,
        maxTurns: run.maxTurns,
        branch: run.branch,
        repository: {
            owner: board.repository.owner,
            name: board.repository.name,
        },
        triggeredBy: run.triggeredBy,
        cycleId: run.cycleId,
        discoveryId: run.discoveryId,
        baseBranch: run.workBase ?? board.config.baseBranch,
    };
}
