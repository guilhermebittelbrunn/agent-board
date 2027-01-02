import {
    type ActiveRunView,
    type CardDiscard,
    type ChecksReport,
    canRunPrComment,
    type ExecutorReport,
    effectiveConfig,
    effectiveLimits,
    findCheckLink,
    findDiscardStage,
    findPullRequestStage,
    isAutomaticResume,
    isUnfixableChecksRun,
    type RequestedExecutor,
    type RunEndReason,
    type RunModelChoice,
    type RunPerson,
    type RunTrigger,
    resolvePullRequestClosure,
    type SplitPart,
    type StageDispatchResult,
    type StageExecutorChoice,
    type StageExecutorRefusal,
    type StageOutcome,
    type StageResult,
    stageRunnersOf,
} from "@repo/kanban-contract";
import type { BoardDTO } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { logEvent } from "@repo/shared/utils/helpers/log";
import { verificationReportOf } from "@/(shared)/lib/agent-contract/stage-verification";
import { openAuditPullRequest } from "@/(shared)/lib/backlog-audit/backlog-audit-pull-request";
import {
    notifyDiscoveryFinished,
    notifyStageResult,
} from "@/(shared)/lib/board-notifications";
import { recordDiscardEvent } from "@/(shared)/lib/card-discard-events";
import { discardEventText } from "@/(shared)/lib/card-discard-rules";
import { agentEventFromTool } from "@/(shared)/lib/card-events";
import { nextTasksOrder } from "@/(shared)/lib/card-order";
import { addDiscoveryProposal } from "@/(shared)/lib/discovery/discovery-proposals";
import {
    appendBoardUpdate,
    pullRequestEventText,
} from "@/(shared)/lib/pull-request/pull-request-events";
import {
    ensurePullRequest,
    mergeBaseIntoCycle,
    removeCycleBranch,
} from "@/(shared)/lib/pull-request/pull-request-open";
import { findLost, findUnclaimed } from "@/(shared)/lib/runner/runner-claim";
import type { BoardSyncState } from "@/(shared)/mappers/board.mapper";
import { type CardRecord, cardIdFor } from "@/(shared)/mappers/card.mapper";
import type { CardEventAttachment } from "@/(shared)/mappers/card-event.mapper";
import type { CycleRecord } from "@/(shared)/mappers/cycle.mapper";
import type { RunRecord } from "@/(shared)/mappers/run.mapper";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { cardEventRepository } from "@/(shared)/repositories/card-event.repository";
import { discoveryRepository } from "@/(shared)/repositories/discovery.repository";
import {
    type BacklogAuditRunResult,
    runRepository,
} from "@/(shared)/repositories/run.repository";
import { onCycleItemSettled } from "./cycle";
import { endCycleRun } from "./cycle-work";
import {
    deadlineFor,
    findExpired,
    type OrchestratorRefusal,
    pickPromotions,
    planCompletion,
    planTrigger,
    toStageDispatch,
} from "./decide";
import { getStageExecutor } from "./executor";
import {
    chooseExecutorFor,
    executorsForRuns,
    ownersWaitingForSlot,
} from "./executor-choice";
import {
    FAKE_AUDIT_REPORT,
    FAKE_DISCOVERY_PROPOSALS,
    isFakeDiscoveryDue,
} from "./fake-discovery";
import { stageRetryText, usageLimitWaitText } from "./retry-events";

export type Board = Pick<
    BoardDTO,
    "id" | "config" | "repository" | "stageSettings"
> &
    Partial<Pick<BoardDTO, "flowSettings" | "dispatchPause">>;

export type TriggerResult =
    | OrchestratorRefusal
    | { ok: true; card: CardRecord; run: RunRecord };

export type StopResult = OrchestratorRefusal | { ok: true; card: CardRecord };

export async function readBack(
    cardId: string,
    runId: string
): Promise<{ card: CardRecord; run: RunRecord } | null> {
    const [card, run] = await Promise.all([
        cardRepository.findById(cardId),
        runRepository.findById(runId),
    ]);
    return card && run ? { card, run } : null;
}

/** Queues `stageKey` on the card and starts it right away when the column has a free slot. */
export async function triggerStage(input: {
    board: Board;
    slug: string;
    stageKey: string;
    by: RunPerson;
    trigger?: RunTrigger;
    cycleId?: string;
    /** Replaces the stage's command; only the cycle sets it. */
    command?: string;
    feedback?: string | null;
    /** Already checked against the bucket; the queueing transaction links them. */
    feedbackAttachments?: CardEventAttachment[];
    requestedExecutor?: RequestedExecutor;
    modelChoice?: Partial<RunModelChoice> | null;
    /** With the `discard` trigger: what the card records while its record stage runs. */
    discard?: CardDiscard;
    now?: Date;
}): Promise<TriggerResult> {
    const now = input.now ?? new Date();
    const attachments = input.feedbackAttachments ?? [];
    const queued = await runRepository.enqueueOnCard(
        cardIdFor(input.board.id, input.slug),
        (card) =>
            planTrigger(card, {
                stageKey: input.stageKey,
                config: input.board.config,
                by: input.by,
                now,
                trigger: input.trigger,
                cycleId: input.cycleId,
                command: input.command,
                requestedExecutor: input.requestedExecutor,
                modelChoice: input.modelChoice,
                feedback: input.feedback,
                withPictures: attachments.length > 0,
                discard: input.discard,
            }),
        input.feedback || attachments.length > 0
            ? {
                  markdown: input.feedback ?? "",
                  attachments,
                  author: { kind: "person", ...input.by },
              }
            : null
    );
    if (!queued.ok) {
        return queued;
    }
    if (
        input.trigger !== "pr_comment" &&
        input.trigger !== "pr_conflict" &&
        input.trigger !== "pr_checks"
    ) {
        await openPullRequestOnEntry({
            board: input.board,
            cardId: queued.cardId,
            stageKey: input.stageKey,
            dispatchAs: input.by,
            now,
        });
    }
    await pumpBoard(input.board, now);
    const stored = await readBack(queued.cardId, queued.runId);
    return stored
        ? { ok: true, ...stored }
        : { ok: false, code: "CARD_NOT_FOUND", status: HTTP_STATUS.NOT_FOUND };
}

async function appendUnfixableChecks(
    cardId: string,
    report: ChecksReport
): Promise<void> {
    const card = await cardRepository.findById(cardId);
    const pullRequest = card?.pullRequest;
    if (card == null || pullRequest == null) {
        return;
    }
    await appendBoardUpdate(
        card,
        pullRequestEventText.checksUnfixable(
            pullRequest.number,
            report.unfixable.map((item) => ({
                ...item,
                url: findCheckLink(
                    pullRequest.checks,
                    pullRequest.headSha,
                    item.check
                ),
            }))
        )
    );
}

async function appendWaitNote(input: {
    board: Board;
    result: Extract<
        Awaited<ReturnType<typeof runRepository.finishOnCard>>,
        { ignored: false }
    >;
    endReason: RunEndReason;
    usageKnown: boolean;
    now: Date;
}): Promise<void> {
    const { board, result, now } = input;
    const { next } = result;
    if (next?.trigger !== "retry" && next?.trigger !== "usage_limit") {
        return;
    }
    const waitMs = result.nextNotBefore
        ? result.nextNotBefore.getTime() - now.getTime()
        : 0;
    await appendBoardUpdate(
        {
            id: result.cardId,
            boardId: board.id,
            lane: result.lane,
            stageKey: next.stageKey,
        },
        next.trigger === "retry"
            ? stageRetryText({
                  attempt: result.retries + 1,
                  max: effectiveLimits(board).maxStageRetries + 1,
                  endReason: input.endReason,
                  waitMs,
                  resume: result.resume,
              })
            : usageLimitWaitText({ known: input.usageKnown, waitMs })
    );
}

/**
 * Applies a stage result to the card. Every result goes through here, whoever reports it
 * (the agent, a timeout, a dispatch that failed), and a second call for the same run is
 * ignored.
 */
export async function completeRun(input: {
    board: Board;
    runId: string;
    outcome: StageOutcome;
    endReason: RunEndReason;
    /** The agent's stage report, when there is one. */
    summary?: string | null;
    /** The reset time the runner read from the CLI, with `endReason: "usage_limited"`. */
    usageResetAt?: string | null;
    /** The error Claude Code reported to the runner; explains the failure, never decides it. */
    cliError?: string | null;
    checksReport?: ChecksReport;
    /** The short result the stage reported; the card keeps the last one of each stage. */
    stageResult?: StageResult;
    /** Parts of a split request; `null` clears a previous proposal, absent leaves it. */
    split?: SplitPart[] | null;
    /** The trigger of the run being closed, which decides whether a checks report counts. */
    trigger?: string;
    /** A failure the board must not repeat on its own, whatever its reason. */
    noRetry?: boolean;
    now?: Date;
}): Promise<{ ignored: boolean }> {
    const now = input.now ?? new Date();
    const checksUnfixable = isUnfixableChecksRun({
        trigger: input.trigger,
        outcome: input.outcome,
        checksReport: input.checksReport,
    });
    const { board } = input;
    const usageResetAt = input.usageResetAt ?? null;
    const result = await runRepository.finishOnCard({
        runId: input.runId,
        close: {
            status: "finished",
            outcome: input.outcome,
            endReason: input.endReason,
            stoppedBy: null,
            ...(usageResetAt === null
                ? {}
                : { usageResetAt: new Date(usageResetAt) }),
            ...(input.cliError ? { cliError: input.cliError } : {}),
        },
        summary: input.summary ?? null,
        stageResult: input.stageResult ?? null,
        split: input.split,
        config: board.config,
        plan: (card, run, cycle) =>
            planCompletion({
                card,
                run,
                outcome: input.outcome,
                endReason: input.endReason,
                usageResetAt,
                checksUnfixable,
                summary: input.summary,
                noRetry: input.noRetry,
                config: effectiveConfig(board),
                stageSettings: board.stageSettings,
                now,
                cycle,
            }),
        now,
    });
    if (result.ignored) {
        return { ignored: true };
    }
    await appendWaitNote({
        board,
        result,
        endReason: input.endReason,
        usageKnown: usageResetAt !== null,
        now,
    });
    if (
        result.next?.trigger === "transition" ||
        result.next?.trigger === "discard"
    ) {
        await openPullRequestOnEntry({
            board,
            cardId: result.cardId,
            stageKey: result.next.stageKey,
            dispatchAs: result.next.triggeredBy,
            now,
        });
    }
    if (result.discard != null) {
        await recordCompletionDiscard(board, result.cardId, result.discard);
    }
    if (checksUnfixable && input.checksReport !== undefined) {
        await appendUnfixableChecks(result.cardId, input.checksReport);
    }
    await notifyStageResult({
        board,
        maxStageRetries: effectiveLimits(board).maxStageRetries,
        runId: input.runId,
        outcome: input.outcome,
        result,
    });
    await settlePullRequest(board, result.cardId);
    await pumpBoard(board, now);
    if (result.cycle !== null) {
        await onCycleItemSettled(board, {
            cycleId: result.cycle.id,
            cardId: result.cardId,
            result: result.cycle.result,
            now,
        });
    }
    return { ignored: false };
}

/** The timeline entry of a discard an agent's result started or finished. */
async function recordCompletionDiscard(
    board: Pick<Board, "id" | "config">,
    cardId: string,
    discard: { phase: "started" | "finished"; record: CardDiscard }
): Promise<void> {
    const { phase, record } = discard;
    const via = findDiscardStage(board.config)?.key ?? null;
    const card = {
        id: cardId,
        boardId: board.id,
        lane: phase === "started" ? ("stage" as const) : ("discarded" as const),
        stageKey: phase === "started" ? via : null,
    };
    if (phase === "finished" && record.recorded === true) {
        await appendBoardUpdate(card, discardEventText.recorded);
        return;
    }
    const { by } = record;
    const stage =
        by.kind === "agent"
            ? board.config.stages.find(
                  (candidate) => candidate.key === by.stageKey
              )
            : undefined;
    await recordDiscardEvent({
        card,
        author:
            by.kind === "person"
                ? by
                : {
                      kind: "agent",
                      name: stage?.agent ?? stage?.command ?? "agent-board",
                  },
        reason: record.reason,
        via: phase === "started" ? via : null,
    });
}

/**
 * Closes a discovery run and its discovery. There is no card to move, no pull request and no
 * retry: the board only frees the slot and starts whatever was waiting for it.
 */
export async function completeDiscoveryRun(input: {
    board: Board;
    runId: string;
    outcome: StageOutcome;
    endReason: RunEndReason;
    summary: string | null;
    now?: Date;
}): Promise<{ ignored: boolean }> {
    const now = input.now ?? new Date();
    const result = await runRepository.finishDiscovery({
        runId: input.runId,
        close: {
            status: "finished",
            outcome: input.outcome,
            endReason: input.endReason,
            stoppedBy: null,
        },
        summary: input.summary,
        now,
    });
    if (result.ignored) {
        return { ignored: true };
    }
    await notifyDiscoveryFinished({
        board: input.board,
        discoveryId: result.discoveryId,
        outcome: input.outcome,
    });
    await pumpBoard(input.board, now);
    return { ignored: false };
}

/**
 * Closes an audit run and its audit. A successful run opens the pull request first, so the run
 * stays live (and a repeated result adopts the same pull request) if the board stops in between.
 * There is no card to move and no retry.
 */
export async function completeBacklogAuditRun(input: {
    board: Board;
    runId: string;
    outcome: StageOutcome;
    endReason: RunEndReason;
    summary: string | null;
    now?: Date;
}): Promise<{ ignored: boolean }> {
    const now = input.now ?? new Date();
    const run = await runRepository.findById(input.runId);
    if (run === null || !run.active || run.auditId === null) {
        return { ignored: true };
    }
    const result: BacklogAuditRunResult =
        input.outcome === "success"
            ? await openAuditPullRequest(input.board, run, input.summary, now)
            : { status: "failed", pullRequest: null, pullRequestError: null };
    const finished = await runRepository.finishBacklogAudit({
        runId: input.runId,
        close: {
            status: "finished",
            outcome: input.outcome,
            endReason: input.endReason,
            stoppedBy: null,
        },
        summary: input.summary,
        result,
        now,
    });
    if (finished.ignored) {
        return { ignored: true };
    }
    await pumpBoard(input.board, now);
    return { ignored: false };
}

/** Closes a run that ended without the agent saying so, whether it belongs to a card, a discovery or an audit. */
export function endRun(input: {
    board: Board;
    run: Pick<RunRecord, "id" | "kind">;
    outcome: StageOutcome;
    endReason: RunEndReason;
    now: Date;
}): Promise<{ ignored: boolean }> {
    const { board, run, outcome, endReason, now } = input;
    if (run.kind === "discovery") {
        return completeDiscoveryRun({
            board,
            runId: run.id,
            outcome,
            endReason,
            summary: null,
            now,
        });
    }
    if (run.kind === "audit") {
        return completeBacklogAuditRun({
            board,
            runId: run.id,
            outcome,
            endReason,
            summary: null,
            now,
        });
    }
    if (run.kind === "cycle") {
        return endCycleRun({
            board,
            runId: run.id,
            outcome,
            endReason,
            now,
        });
    }
    return completeRun({ board, runId: run.id, outcome, endReason, now });
}

/** The cycle reaches GitHub through here, next to the other calls a stage makes on entry. */
export function updateCycleBranch(
    board: Board,
    cycle: Pick<CycleRecord, "id" | "branch">
): Promise<void> {
    return mergeBaseIntoCycle(board, cycle);
}

export function dropCycleBranch(
    board: Board,
    branch: string,
    cards: readonly CardRecord[]
): Promise<boolean> {
    return removeCycleBranch(board, branch, cards);
}

/**
 * Opens the pull request before the stage command runs, so the command already finds it.
 * A failure stays on the card for a person to retry; it never fails the caller.
 */
async function openPullRequestOnEntry({
    board,
    cardId,
    stageKey,
    dispatchAs,
    now,
}: {
    board: Board;
    cardId: string;
    stageKey: string;
    dispatchAs: RunPerson;
    now: Date;
}): Promise<void> {
    if (findPullRequestStage(board.config)?.key !== stageKey) {
        return;
    }
    try {
        await ensurePullRequest({ board, cardId, dispatchAs, now });
    } catch {
        logEvent("github", "pull-request-open-crashed", {
            boardId: board.id,
            cardId,
        });
    }
}

/**
 * Moves a card whose pull request was merged (to Done) or closed (to the end of Tasks); a card
 * whose discard waits on that pull request goes to Discarded either way. With a live run
 * nothing moves: `completeRun` calls this again once that run ends.
 */
export async function settlePullRequest(
    board: Pick<Board, "id" | "config">,
    cardId: string
): Promise<void> {
    const card = await cardRepository.findById(cardId);
    if (card === null) {
        return;
    }
    const closure = resolvePullRequestClosure(
        card,
        findPullRequestStage(board.config)?.key
    );
    if (closure === null) {
        return;
    }
    if (closure.lane === "discarded") {
        await cardRepository.finishDiscard(card.id, {
            recorded: closure.recorded,
        });
        await appendBoardUpdate(
            { ...card, lane: "discarded", stageKey: null },
            closure.recorded
                ? discardEventText.recordMerged
                : discardEventText.recordClosed
        );
        return;
    }
    const order =
        closure.lane === "tasks"
            ? nextTasksOrder(await cardRepository.listByBoard(board.id))
            : undefined;
    await cardRepository.move(card.id, {
        lane: closure.lane,
        order,
        movedByUserId: null,
    });
}

/** A comment run that has not started reads every comment on the pull request when it does, so a later comment needs no follow-up. */
async function isCommentRunStillQueued(
    card: Pick<CardRecord, "activeRunId" | "activeRun">
): Promise<boolean> {
    if (card.activeRunId === null || card.activeRun?.phase !== "queued") {
        return false;
    }
    const live = await runRepository.findById(card.activeRunId);
    return live?.trigger === "pr_comment" && live.status === "queued";
}

/**
 * A new comment or review on the card's pull request runs the comment command. With a run
 * still live, or the hourly limit reached, the comment is kept as waiting: the end of the
 * live run picks it up.
 */
export async function onPullRequestComment(
    board: Board,
    cardId: string,
    now: Date
): Promise<void> {
    const stage = findPullRequestStage(board.config);
    const limit = board.config.limits.maxPrCommentRunsPerHour;
    if (stage?.onPrComment === undefined || limit === 0) {
        return;
    }
    const card = await cardRepository.findById(cardId);
    const pullRequest = card?.pullRequest;
    if (
        card === null ||
        pullRequest == null ||
        pullRequest.state !== "open" ||
        card.lane !== "stage" ||
        card.stageKey !== stage.key
    ) {
        return;
    }
    const withinLimit = canRunPrComment(pullRequest.commentRunsAt, now, limit);
    if (withinLimit && card.activeRunId === null) {
        const started = await triggerStage({
            board,
            slug: card.slug,
            stageKey: stage.key,
            by: pullRequest.dispatchAs,
            trigger: "pr_comment",
            now,
        });
        if (started.ok || started.code !== "CARD_RUN_ACTIVE") {
            return;
        }
    }
    if (await isCommentRunStillQueued(card)) {
        return;
    }
    await cardRepository.updatePullRequest(card.id, (stored) =>
        stored.pullRequest?.state === "open"
            ? {
                  pullRequest: {
                      ...stored.pullRequest,
                      unhandledCommentAt: now.toISOString(),
                  },
              }
            : null
    );
    if (!withinLimit && pullRequest.unhandledCommentAt === null) {
        await appendBoardUpdate(
            card,
            pullRequestEventText.commentLimit(limit, stage.onPrComment)
        );
    }
}

export async function stopRun(input: {
    board: Board;
    slug: string;
    by: RunPerson;
    now?: Date;
}): Promise<StopResult> {
    const now = input.now ?? new Date();
    const stopped = await runRepository.stopOnCard(
        cardIdFor(input.board.id, input.slug),
        input.by,
        now
    );
    if (!stopped.ok) {
        return stopped;
    }
    const run = await runRepository.findById(stopped.runId);
    if (run?.executor) {
        await getStageExecutor(run.executor)?.cancel(stopped.runId);
    }
    await pumpBoard(input.board, now);
    if (stopped.cycleId !== null) {
        await onCycleItemSettled(input.board, {
            cycleId: stopped.cycleId,
            cardId: stopped.cardId,
            result: "stopped",
            now,
        });
    }
    const card = await cardRepository.findById(stopped.cardId);
    return card
        ? { ok: true, card }
        : { ok: false, code: "CARD_NOT_FOUND", status: HTTP_STATUS.NOT_FOUND };
}

/**
 * After a person answers a stage's questions, runs that stage again so the agent reads
 * the answers. A card that is not waiting, or a board without an executor, is left alone.
 */
export async function resumeAfterAnswer(input: {
    board: Board;
    slug: string;
    by: RunPerson;
    now?: Date;
}): Promise<void> {
    const card = await cardRepository.findBySlug(input.board.id, input.slug);
    if (
        card === null ||
        !(card.lane === "stage" || card.lane === "drafts") ||
        card.stageKey === null ||
        card.state !== "waiting_input" ||
        card.activeRunId !== null ||
        card.pendingAsk !== null
    ) {
        return;
    }
    const asked =
        card.lastRun === null
            ? null
            : await runRepository.findById(card.lastRun.id);
    const sameAsker =
        asked !== null && asked.triggeredBy.userId === input.by.userId;
    const requested = sameAsker ? asked.requestedExecutor : "auto";
    const choice = await chooseExecutorFor(
        input.by.userId,
        input.now,
        stageRunnersOf(input.board.config, card.stageKey),
        { boardId: input.board.id, stageKey: card.stageKey, requested }
    );
    if (!choice.ok) {
        return;
    }
    await triggerStage({
        board: input.board,
        slug: input.slug,
        stageKey: card.stageKey,
        by: input.by,
        trigger: "answer",
        now: input.now,
        requestedExecutor: requested,
        modelChoice: sameAsker ? asked.modelOverride : null,
    });
}

const REFUSAL_END_REASON: Record<
    Exclude<StageExecutorRefusal, "choice_unavailable">,
    RunEndReason
> = {
    stage_not_served: "no_credential",
    runner_outdated: "runner_outdated",
    no_executor: "no_runner",
};

function endReasonOfRefusal(
    choice: StageExecutorChoice | undefined,
    run: Pick<RunRecord, "requestedExecutor">
): RunEndReason {
    if (!choice || choice.ok) {
        return "no_runner";
    }
    if (choice.refusal === "choice_unavailable") {
        return run.requestedExecutor === "cloud"
            ? "no_credential"
            : "no_runner";
    }
    return REFUSAL_END_REASON[choice.refusal];
}

/**
 * Starts what fits in the columns. Each run gets the executor of the person who triggered
 * it, so a runner only ever runs its owner's stages. A run whose person has no executor
 * ends right away: `no_credential` when nothing they own can serve that stage, `no_runner`
 * when an online runner would, and `runner_outdated` when their online runners are too old to
 * know the kind of run.
 */
export async function pumpBoard(board: Board, now: Date): Promise<void> {
    if (board.dispatchPause) {
        return;
    }
    const live = await runRepository.listActiveByBoard(board.id);
    const queued = live.filter((run) => run.status === "queued");
    if (queued.length === 0) {
        return;
    }
    const choices = await executorsForRuns(queued, board.config, now, board.id);
    const started = await runRepository.promote({
        boardId: board.id,
        // A run queued after `live` was read has no choice yet; the pump of the request that
        // queued it read it, so it stays queued here instead of starting with no executor.
        pick: (runs, stored, held) =>
            pickPromotions(runs, stored.stageSettings, {
                now,
                paused: Boolean(stored.dispatchPause),
                heldCycleId: held.pausedCycleId,
                startsEarly: (run) => {
                    const choice = choices.get(run.id);
                    return choice?.ok === true && choice.executor === "local";
                },
            }).filter((run) => choices.has(run.id)),
        executorFor: (run) => {
            const choice = choices.get(run.id);
            return choice?.ok ? choice.executor : null;
        },
        deadlineFor: (startedAt, stored) =>
            deadlineFor(startedAt, stored.config),
        now,
    });
    for (const run of started) {
        const executor =
            run.executor === null ? null : getStageExecutor(run.executor);
        if (executor === null) {
            const endReason = endReasonOfRefusal(choices.get(run.id), run);
            logEvent("orchestrator", endReason, {
                boardId: board.id,
                runId: run.id,
            });
            await endRun({ board, run, outcome: "failed", endReason, now });
            continue;
        }
        const result = await executor
            .dispatch(toStageDispatch(run, board))
            .catch((): StageDispatchResult => ({ ok: false, reason: "threw" }));
        if (result.ok) {
            if (result.sessionUrl) {
                await runRepository.setSessionUrl(run.id, result.sessionUrl);
            }
            continue;
        }
        const endReason = result.endReason ?? "dispatch_failed";
        logEvent("orchestrator", endReason, {
            boardId: board.id,
            runId: run.id,
        });
        await endRun({ board, run, outcome: "failed", endReason, now });
    }
}

const toActiveRunView = (run: RunRecord): ActiveRunView => ({
    runId: run.id,
    cardId: run.cardId,
    slug: run.slug,
    stageKey: run.stageKey,
    command: run.command,
    cycleId: run.cycleId,
    startedAt: new Date(run.startedAt ?? run.queuedAt),
});

/** Writes what an executor reported on the timeline, the way an agent's tools would. */
async function recordReport(
    board: Board,
    run: RunRecord,
    report: ExecutorReport
): Promise<void> {
    const card = await cardRepository.findById(run.cardId);
    if (card === null) {
        return;
    }
    const ctx = { card, config: board.config };
    const ref = { cardId: run.cardId, stage: run.stageKey };
    const events = [
        ...(report.questions
            ? [
                  agentEventFromTool(
                      {
                          tool: "ask",
                          input: { ...ref, questions: report.questions },
                      },
                      ctx
                  ),
              ]
            : []),
        agentEventFromTool(
            {
                tool: "complete_stage",
                input: {
                    ...ref,
                    outcome: report.outcome,
                    summary: report.summary,
                    decisions: report.decisions,
                },
            },
            ctx
        ),
    ];
    for (const event of events) {
        if (event.ok) {
            await cardEventRepository.appendAgentEvent(card, {
                ...event.write,
                ...(event.write.type === "report"
                    ? {
                          verification: verificationReportOf(
                              run,
                              report.outcome
                          ),
                      }
                    : {}),
                runId: run.id,
                cycleId: run.cycleId,
            });
        }
    }
}

/**
 * The test executor's discovery: after the usual delay it sends proposals from a fixed list
 * through the same path as the agent's `propose_spec`, skipping the ones the board refuses,
 * until the requested count is reached.
 */
async function collectFakeDiscoveries(
    board: Board,
    runs: RunRecord[],
    now: Date
): Promise<void> {
    for (const run of runs) {
        if (
            run.discoveryId === null ||
            !isFakeDiscoveryDue(run.startedAt, now)
        ) {
            continue;
        }
        const discovery = await discoveryRepository.findById(run.discoveryId);
        if (discovery === null) {
            continue;
        }
        let sent = discovery.proposals.length;
        for (const proposal of FAKE_DISCOVERY_PROPOSALS) {
            if (sent >= discovery.count) {
                break;
            }
            const outcome = await addDiscoveryProposal(
                discovery.id,
                { ...proposal, discoveryId: discovery.id },
                now
            );
            if (outcome.ok) {
                sent += 1;
            }
        }
        await completeDiscoveryRun({
            board,
            runId: run.id,
            outcome: "success",
            endReason: "agent",
            summary: `${sent} propostas enviadas.`,
            now,
        });
    }
}

/**
 * The test executor's audit: after the usual delay it ends with a fixed report, which opens the
 * audit's pull request through the same path as the agent's `complete_stage`.
 */
async function collectFakeAudits(
    board: Board,
    runs: RunRecord[],
    now: Date
): Promise<void> {
    for (const run of runs) {
        if (!isFakeDiscoveryDue(run.startedAt, now)) {
            continue;
        }
        await completeBacklogAuditRun({
            board,
            runId: run.id,
            outcome: "success",
            endReason: "agent",
            summary: FAKE_AUDIT_REPORT,
            now,
        });
    }
}

/** A board counted with no live run costs no query; a count off from the runs is written back. */
export async function liveRunsOf(
    board: Board,
    sync: BoardSyncState | null
): Promise<RunRecord[]> {
    if (sync?.activeRunCount === 0) {
        return [];
    }
    const runs = await runRepository.listActiveByBoard(board.id);
    if (sync !== null && sync.activeRunCount !== runs.length) {
        await runRepository.reconcileActiveCount(board.id);
    }
    return runs;
}

/** Local runs no runner took in time, or whose runner went silent; `closed` gains their ids. */
async function endRunsWithoutRunner(
    board: Board,
    runs: RunRecord[],
    closed: Set<string>,
    now: Date
): Promise<void> {
    const late = findUnclaimed(runs, now);
    const busy = await ownersWaitingForSlot(late, now);
    const orphaned = [
        ...findUnclaimed(late, now, (run) =>
            run.continuation === null ||
            isAutomaticResume(run.continuation.reason)
                ? busy.has(`${run.triggeredBy.userId}:${run.kind}`)
                : busy.has(`runner:${run.continuation.runnerId}`)
        ).map((run) => ({
            run,
            endReason: "no_runner" as const,
        })),
        ...findLost(runs, now).map((run) => ({
            run,
            endReason: "runner_lost" as const,
        })),
    ];
    for (const { run, endReason } of orphaned) {
        if (closed.has(run.id)) {
            continue;
        }
        closed.add(run.id);
        await endRun({ board, run, outcome: "failed", endReason, now });
    }
}

/**
 * What depends on the clock rather than on a request: runs past their deadline, runs whose
 * runner went silent, and the results an executor collects by itself. Board reads, runner
 * polls and the daily cron call it, which stands in for a scheduler the free plans do not offer.
 * Answers the runs it read and did not close.
 */
export async function tick(
    board: Board,
    now = new Date(),
    sync: BoardSyncState | null = null
): Promise<RunRecord[]> {
    const runs = await liveRunsOf(board, sync);
    if (runs.length === 0) {
        return [];
    }
    const expired = findExpired(runs, now);
    for (const run of expired) {
        await endRun({
            board,
            run,
            outcome: "failed",
            endReason: "timeout",
            now,
        });
    }

    const expiredIds = new Set(expired.map((run) => run.id));
    await endRunsWithoutRunner(board, runs, expiredIds, now);

    const fake = getStageExecutor("fake");
    const running = runs.filter(
        (run) =>
            run.status === "running" &&
            run.executor === "fake" &&
            run.kind === "card" &&
            !expiredIds.has(run.id)
    );
    await collectFakeDiscoveries(
        board,
        runs.filter(
            (run) =>
                run.status === "running" &&
                run.executor === "fake" &&
                run.kind === "discovery" &&
                !expiredIds.has(run.id)
        ),
        now
    );
    await collectFakeAudits(
        board,
        runs.filter(
            (run) =>
                run.status === "running" &&
                run.executor === "fake" &&
                run.kind === "audit" &&
                !expiredIds.has(run.id)
        ),
        now
    );
    if (fake?.collect && running.length > 0) {
        const byId = new Map(running.map((run) => [run.id, run]));
        const reports = await fake.collect(running.map(toActiveRunView), now);
        for (const report of reports) {
            const run = byId.get(report.runId);
            if (run === undefined) {
                continue;
            }
            await recordReport(board, run, report);
            await completeRun({
                board,
                runId: run.id,
                outcome: report.outcome,
                endReason: "agent",
                stageResult: report.result,
                now,
            });
        }
    }

    if (runs.some((run) => run.status === "queued")) {
        await pumpBoard(board, now);
    }
    return runs.filter((run) => !expiredIds.has(run.id));
}
