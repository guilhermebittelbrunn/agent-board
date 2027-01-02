import {
    type BacklogAuditStatus,
    backlogAuditBranch,
    type CardActiveRun,
    type CardCycleWork,
    type CardDiscard,
    type CardEventAuthor,
    type CardLane,
    type CycleItemResult,
    inheritedModelOverride,
    isBacklogAuditLive,
    REPO_SETUP_ADAPT_STAGE,
    RUN_TRIGGERS,
    type RunEndReason,
    type RunPerson,
    type RunTrigger,
    retryBackoffMs,
    SPEC_STAGE_KEY,
    type SplitPart,
    type StageExecutorKind,
    type StageResult,
} from "@repo/kanban-contract";
import type { BoardDTO } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type {
    DocumentReference,
    DocumentSnapshot,
    Transaction,
} from "firebase-admin/firestore";
import {
    type AutomaticResume,
    automaticResume,
    continuesOnOf,
} from "@/(shared)/lib/orchestrator/automatic-resume";
import {
    type CompletionPlan,
    lastRunOf,
    newRunFor,
    nextRequestedExecutor,
    type OrchestratorRefusal,
    promotedPhase,
    type RunClose,
    startOf,
    type TriggerPlan,
} from "@/(shared)/lib/orchestrator/decide";
import { isUsableDocumentId } from "@/(shared)/lib/pagination";
import db from "../infra/database";
import {
    BACKLOG_AUDIT_TABLE,
    type BacklogAuditPullRequest,
    type BacklogAuditRecord,
    backlogAuditMapper,
    type NewBacklogAudit,
    newBacklogAuditDocument,
} from "../mappers/backlog-audit.mapper";
import { boardMapper } from "../mappers/board.mapper";
import {
    activeRunDocument,
    CARD_TABLE,
    type CardRecord,
    cardMapper,
    discardDocument,
    pullRequestDocument,
    splitDocument,
    stageResultDocument,
} from "../mappers/card.mapper";
import {
    CARD_EVENT_TABLE,
    type CardEventAttachment,
    cardEventDocument,
} from "../mappers/card-event.mapper";
import {
    CYCLE_TABLE,
    type CycleItemRecord,
    type CycleRecord,
    cycleItemsDocument,
    cycleMapper,
} from "../mappers/cycle.mapper";
import {
    DISCOVERY_TABLE,
    type DiscoveryRecord,
    discoveryMapper,
    type NewDiscovery,
    newDiscoveryDocument,
} from "../mappers/discovery.mapper";
import {
    REPO_SETUP_TABLE,
    type RepoSetupRecord,
} from "../mappers/repo-setup.mapper";
import {
    type NewRun,
    newRunDocument,
    RUN_TABLE,
    type RunContinuation,
    type RunRecord,
    type RunTokenState,
    runMapper,
    toRunTokenState,
} from "../mappers/run.mapper";
import { BaseRepository } from "./base.repository";
import { bumpBoardInTransaction } from "./board-revision";
import { markPendingUndelivered } from "./comment-delivery";
import { readClaim } from "./pending-upload.repository";

export type StageFeedbackWrite = {
    markdown: string;
    attachments: CardEventAttachment[];
    author: CardEventAuthor;
};

export type EnqueueResult =
    | OrchestratorRefusal
    | { ok: true; cardId: string; runId: string };

/** The run the completion queued, so the caller acts on it without reading it back. */
export type FinishedNextRun = {
    id: string;
    stageKey: string;
    trigger: RunTrigger;
    triggeredBy: RunPerson;
};

/** The card left its cycle with this result; the caller records it on the cycle. */
export type FinishedCycleItem = { id: string; result: CycleItemResult };

/** A discard the result started (the card now waits on the record stage) or finished (the card is in Discarded). */
export type FinishedDiscard = {
    phase: "started" | "finished";
    record: CardDiscard;
};

export type FinishResult =
    | { ignored: true }
    | {
          ignored: false;
          cardId: string;
          lane: CardLane;
          retries: number;
          nextRunId: string | null;
          next: FinishedNextRun | null;
          /** When a retry may start; `null` or absent when the next run is not a retry. */
          nextNotBefore?: Date | null;
          /** Whether the next run continues the session; `null` when the runner had not reported yet. */
          resume?: AutomaticResume | null;
          cycle: FinishedCycleItem | null;
          discard?: FinishedDiscard | null;
      };

export type EnqueueDiscoveryResult =
    | OrchestratorRefusal
    | { ok: true; discovery: DiscoveryRecord; runId: string };

export type FinishDiscoveryResult =
    | { ignored: true }
    | { ignored: false; discoveryId: string | null };

export type EnqueueBacklogAuditResult =
    | OrchestratorRefusal
    | { ok: true; audit: BacklogAuditRecord; runId: string };

export type BacklogAuditRunResult = {
    status: BacklogAuditStatus;
    pullRequest: BacklogAuditPullRequest | null;
    pullRequestError: string | null;
};

export type FinishBacklogAuditResult =
    | { ignored: true }
    | { ignored: false; auditId: string | null };

export type FinishRepoSetupResult =
    | { ignored: true }
    | { ignored: false; setupId: string | null };

export type SetTokenResult = { ok: true; expiresAt: string } | { ok: false };

export type RunWithToken = { run: RunRecord; token: RunTokenState };

export type StopResult =
    | OrchestratorRefusal
    | { ok: true; cardId: string; runId: string; cycleId: string | null };

const BOARD_TABLE = "board";

const queuedRun = (
    id: string,
    notBefore: Date | null,
    waitsForUsageLimit = false
): CardActiveRun => ({
    id,
    phase: "queued",
    runnerName: null,
    claimedAt: null,
    startedAt: null,
    notBefore: notBefore?.toISOString() ?? null,
    waitsForUsageLimit,
});

const promotedRun = (run: RunRecord): CardActiveRun => ({
    ...continuesOnOf(run.continuation),
    id: run.id,
    phase: promotedPhase(run.executor),
    runnerName: null,
    claimedAt: null,
    startedAt: run.startedAt,
    notBefore: run.notBefore,
    waitsForUsageLimit: run.trigger === "usage_limit",
});

const pullRequestPatch = (
    pullRequest: CompletionPlan["card"]["pullRequest"]
): Record<string, unknown> =>
    pullRequest === undefined
        ? {}
        : { pullRequest: pullRequestDocument(pullRequest) };

function finishedNextRun(
    next: CompletionPlan["next"],
    nextRunId: string | null,
    run: RunRecord
): FinishedNextRun | null {
    if (next === null || nextRunId === null) {
        return null;
    }
    return {
        id: nextRunId,
        stageKey: next.stage.key,
        trigger: next.trigger,
        triggeredBy: run.triggeredBy,
    };
}

const MS_PER_MINUTE = 60_000;

/** A retry waits its backoff, a usage limit wait waits for the reset; any other run starts now. */
function nextRunStart(
    planned: CompletionPlan,
    retries: number,
    now: Date
): Date | null {
    if (planned.next?.trigger === "retry") {
        return new Date(now.getTime() + retryBackoffMs(retries));
    }
    return planned.resumeAt ?? null;
}

const queuedRunDocument = (
    runId: string | null,
    notBefore: Date | null,
    waitsForUsageLimit: boolean,
    continuation: RunContinuation | null = null
): Record<string, unknown> | null =>
    runId === null
        ? null
        : activeRunDocument({
              ...queuedRun(runId, notBefore, waitsForUsageLimit),
              ...continuesOnOf(continuation),
          });

/**
 * What the run queued by a result takes from the one it closes. Only what the runner already
 * reported counts; otherwise its finish links the next run.
 */
function resumeForNext(
    run: RunRecord,
    input: {
        next: CompletionPlan["next"];
        endReason: RunEndReason;
        nextNotBefore: Date | null;
        now: Date;
    }
) {
    const trigger = input.next?.trigger;
    const inherits = trigger === "retry" || trigger === "usage_limit";
    const resume =
        inherits && run.runnerFinishedAt !== null
            ? automaticResume(run, {
                  endReason: input.endReason,
                  startsAt: input.nextNotBefore ?? input.now,
                  keptAt: new Date(run.runnerFinishedAt),
              })
            : null;
    const carried = inherits ? run.timeoutResumes : 0;
    return {
        resume,
        continuation: resume?.ok ? resume.continuation : null,
        timeoutResumes: resume?.ok ? resume.timeoutResumes : carried,
    };
}

const refuse = (code: string, status: number): OrchestratorRefusal => ({
    ok: false,
    code,
    status,
});

/** Only the person who triggered a run may start it early, and only while no runner took it. */
function startNowRefusal(
    run: RunRecord,
    by: RunPerson,
    now: Date
): OrchestratorRefusal | null {
    if (run.triggeredBy.userId !== by.userId) {
        return refuse("CARD_RUN_NOT_OWNED", HTTP_STATUS.FORBIDDEN);
    }
    const waiting =
        run.notBefore !== null && Date.parse(run.notBefore) > now.getTime();
    return run.runnerId !== null || !waiting
        ? refuse("CARD_RUN_NOT_WAITING", HTTP_STATUS.CONFLICT)
        : null;
}

function liveCard(snapshot: DocumentSnapshot): CardRecord | null {
    const data = snapshot.data();
    if (!(snapshot.exists && data) || data.deletedAt != null) {
        return null;
    }
    return cardMapper.toDTO({ id: snapshot.id, ...data });
}

const pausedCycleIdOf = (boardData: Record<string, unknown>): string | null =>
    typeof boardData.pausedCycleId === "string" &&
    boardData.pausedCycleId !== ""
        ? boardData.pausedCycleId
        : null;

/** The plan of the cycle the card stays in; `null` once it leaves, so the inheritance rule applies. */
const cyclePlanOf = (
    card: Pick<CardRecord, "cycleId">,
    cycle: CycleRecord | null,
    leavesCycle: boolean
) =>
    card.cycleId !== null && !leavesCycle && cycle !== null
        ? cycle.executorPlan
        : null;

/** Absent leaves the card's split as it is; `null` clears the previous proposal. */
const splitPatch = (runId: string, parts: SplitPart[] | null | undefined) => {
    if (parts === undefined) {
        return {};
    }
    return { split: parts === null ? null : splitDocument(runId, parts) };
};

/** Replaces the stage's own entry of the result map; the other stages' entries stay as they are. */
const stageResultPatch = (
    stageKey: string,
    stageResult: StageResult | null,
    at: Date
) =>
    stageResult === null
        ? {}
        : {
              [`stageResults.${stageKey}`]: stageResultDocument(
                  stageResult,
                  at
              ),
          };

/**
 * Every write that changes a card's run goes through a transaction here, so two people
 * dragging the same card, or a result arriving twice, cannot both win.
 */
function discardPatch(
    discard: CardDiscard | undefined,
    lane: CardRecord["lane"]
): Record<string, unknown> {
    return {
        ...(discard === undefined ? {} : { discard: discardDocument(discard) }),
        ...(lane === "discarded"
            ? { pendingAsk: null, doneBySync: false }
            : {}),
    };
}

/**
 * What the end of a cycle's live run writes on the cycle: the run is freed, the task it measured
 * goes back to the queue unless the measurement says otherwise, and an end with nothing measured
 * is counted against that work.
 */
function endedCycleWork(
    cycle: CycleRecord,
    run: Pick<RunRecord, "cycleWork">,
    input: { patch?: Partial<CycleItemRecord>; unmeasured: boolean }
) {
    const slug = run.cycleWork?.op === "integrate" ? run.cycleWork.slug : null;
    const before =
        slug === null
            ? cycle.branch?.gateFailures
            : cycle.items.find((item) => item.slug === slug)?.integration
                  ?.gateFailures;
    const failed = input.unmeasured ? { slug, times: (before ?? 0) + 1 } : null;
    const items = cycle.items.map((item) =>
        item.slug === slug && item.integration?.step === "measuring"
            ? {
                  ...item,
                  integration: {
                      ...item.integration,
                      step: "queued" as const,
                      ...(failed ? { gateFailures: failed.times } : {}),
                  },
                  ...input.patch,
              }
            : item
    );
    return {
        failed,
        update: {
            "branch.activeRunId": null,
            ...(failed?.slug === null
                ? { "branch.gateFailures": failed.times }
                : {}),
            items: cycleItemsDocument(items),
        },
    };
}

class RunRepository extends BaseRepository<RunRecord> {
    constructor() {
        super(db, RUN_TABLE, runMapper);
    }

    private cardRef(cardId: string) {
        return this.db.collection(CARD_TABLE).doc(cardId);
    }

    /** Equality on `cardId` only, so no composite index; a card holds a few dozen runs, sorted here. */
    async listByCard(cardId: string): Promise<RunRecord[]> {
        const snapshot = await this.db
            .collection(this.table)
            .where("cardId", "==", cardId)
            .get();
        return snapshot.docs
            .map((docSnap) =>
                this.toDTO(
                    docSnap.id,
                    docSnap.data() as Record<string, unknown>
                )
            )
            .filter((run) => run.deletedAt === null)
            .sort(
                (left, right) =>
                    left.queuedAt.localeCompare(right.queuedAt) ||
                    left.id.localeCompare(right.id)
            );
    }

    private async readCycle(
        transaction: Transaction,
        cycleId: string
    ): Promise<CycleRecord | null> {
        if (!isUsableDocumentId(cycleId)) {
            return null;
        }
        const snapshot = await transaction.get(
            this.db.collection(CYCLE_TABLE).doc(cycleId)
        );
        const data = snapshot.data();
        if (!(snapshot.exists && data)) {
            return null;
        }
        return cycleMapper.toDTO({ id: snapshot.id, ...data });
    }

    /** Only equality filters, so no composite index; a board has tens of live runs at most. */
    async listActiveByBoard(boardId: string): Promise<RunRecord[]> {
        const snapshot = await this.db
            .collection(this.table)
            .where("boardId", "==", boardId)
            .where("active", "==", true)
            .get();
        return snapshot.docs.map((docSnap) =>
            this.toDTO(docSnap.id, docSnap.data() as Record<string, unknown>)
        );
    }

    /** Every board with a live run, whatever its counter says. Setup runs have no board. */
    async listBoardIdsWithActiveRuns(): Promise<string[]> {
        const snapshot = await this.db
            .collection(this.table)
            .where("active", "==", true)
            .get();
        const boardIds = snapshot.docs.map(
            (docSnap) => docSnap.data().boardId as string
        );
        return [...new Set(boardIds.filter(Boolean))];
    }

    /** Ordered by `finishedAt`, which needs the composite index on `boardId` + `finishedAt`; live runs have none and stay out. */
    async listFinishedSince(
        boardId: string,
        since: Date,
        limit: number
    ): Promise<RunRecord[]> {
        const snapshot = await this.db
            .collection(this.table)
            .where("boardId", "==", boardId)
            .where("finishedAt", ">=", since)
            .orderBy("finishedAt", "desc")
            .limit(limit)
            .get();
        return snapshot.docs.map((docSnap) =>
            this.toDTO(docSnap.id, docSnap.data() as Record<string, unknown>)
        );
    }

    /** The trigger of each run behind these ids; runs that are gone or have no known trigger are left out. */
    async findTriggers(
        ids: readonly string[]
    ): Promise<Map<string, RunTrigger>> {
        const usable = [...new Set(ids)].filter((id) => isUsableDocumentId(id));
        const triggers = new Map<string, RunTrigger>();
        if (usable.length === 0) {
            return triggers;
        }
        const snapshots = await this.db.getAll(
            ...usable.map((id) => this.db.collection(this.table).doc(id))
        );
        for (const snapshot of snapshots) {
            const raw = snapshot.data()?.trigger;
            const trigger = RUN_TRIGGERS.find((known) => known === raw);
            if (trigger) {
                triggers.set(snapshot.id, trigger);
            }
        }
        return triggers;
    }

    /**
     * Sets the board's live run count from the runs themselves, for a board written before
     * the count existed or after a script wrote runs directly. Answers the count written.
     */
    async reconcileActiveCount(boardId: string): Promise<number> {
        const boardRef = this.db.collection(BOARD_TABLE).doc(boardId);
        const activeQuery = this.db
            .collection(this.table)
            .where("boardId", "==", boardId)
            .where("active", "==", true);
        return await this.db.runTransaction(async (transaction) => {
            const boardSnap = await transaction.get(boardRef);
            const active = await transaction.get(activeQuery);
            if (boardSnap.exists) {
                transaction.update(boardRef, { activeRunCount: active.size });
            }
            return active.size;
        });
    }

    async findWithToken(runId: string): Promise<RunWithToken | null> {
        if (!isUsableDocumentId(runId)) {
            return null;
        }
        const snapshot = await this.db.collection(this.table).doc(runId).get();
        const data = snapshot.data();
        if (!(snapshot.exists && data) || data.deletedAt != null) {
            return null;
        }
        return {
            run: this.toDTO(snapshot.id, data),
            token: toRunTokenState(data),
        };
    }

    /**
     * Stores the hash of a new agent token on a running run, expiring with its deadline.
     * A run that is queued, closed or without a deadline gets no token.
     */
    async setToken(runId: string, tokenHash: string): Promise<SetTokenResult> {
        if (!isUsableDocumentId(runId)) {
            return { ok: false };
        }
        const runRef = this.db.collection(this.table).doc(runId);
        return await this.db.runTransaction(
            async (transaction): Promise<SetTokenResult> => {
                const snapshot = await transaction.get(runRef);
                const data = snapshot.data();
                if (!(snapshot.exists && data) || data.deletedAt != null) {
                    return { ok: false };
                }
                const run = this.toDTO(snapshot.id, data);
                if (
                    !run.active ||
                    run.status !== "running" ||
                    run.deadlineAt === null
                ) {
                    return { ok: false };
                }
                const expiresAt = new Date(run.deadlineAt);
                transaction.update(runRef, {
                    tokenHash,
                    tokenExpiresAt: expiresAt,
                    updatedAt: new Date(),
                });
                return { ok: true, expiresAt: run.deadlineAt };
            }
        );
    }

    async setSessionUrl(runId: string, sessionUrl: string): Promise<void> {
        if (!isUsableDocumentId(runId)) {
            return;
        }
        await this.update({ id: runId, sessionUrl });
    }

    /** The pictures of a stage request, still free to be linked; an empty list without any. */
    private claimFeedback(
        transaction: Transaction,
        boardId: string,
        feedback: StageFeedbackWrite | null
    ): Promise<DocumentReference[] | null> {
        return readClaim(transaction, this.db, {
            ownerId:
                feedback?.author.kind === "person"
                    ? feedback.author.userId
                    : "",
            boardId,
            ids: feedback?.attachments.map((item) => item.id) ?? [],
        });
    }

    private writeFeedback(
        transaction: Transaction,
        feedback: StageFeedbackWrite,
        target: { run: NewRun; runId: string; cardId: string; now: Date }
    ): DocumentReference {
        const ref = this.db.collection(CARD_EVENT_TABLE).doc();
        transaction.set(ref, {
            ...cardEventDocument({
                boardId: target.run.boardId,
                cardId: target.cardId,
                stageKey: target.run.stageKey,
                lane:
                    target.run.stageKey === SPEC_STAGE_KEY ? "drafts" : "stage",
                type: "comment",
                author: feedback.author,
                markdown: feedback.markdown,
                attachments: feedback.attachments,
                runId: target.runId,
                cycleId: null,
            }),
            createdAt: target.now,
            updatedAt: target.now,
            deletedAt: null,
        });
        return ref;
    }

    async enqueueOnCard(
        cardId: string,
        plan: (card: CardRecord | null) => TriggerPlan,
        feedback: StageFeedbackWrite | null = null
    ): Promise<EnqueueResult> {
        if (!isUsableDocumentId(cardId)) {
            return {
                ok: false,
                code: "CARD_NOT_FOUND",
                status: HTTP_STATUS.NOT_FOUND,
            };
        }
        const cardRef = this.cardRef(cardId);
        const runRef = this.db.collection(this.table).doc();
        return await this.db.runTransaction(
            async (transaction): Promise<EnqueueResult> => {
                const decided = plan(liveCard(await transaction.get(cardRef)));
                if (!decided.ok) {
                    return decided;
                }
                const claimed = await this.claimFeedback(
                    transaction,
                    decided.run.boardId,
                    feedback
                );
                if (claimed === null) {
                    return {
                        ok: false,
                        code: "CARD_COMMENT_ATTACHMENT_INVALID",
                        status: HTTP_STATUS.UNPROCESSABLE_ENTITY,
                    };
                }
                const now = decided.card.updatedAt as Date;
                transaction.set(runRef, newRunDocument(decided.run, now));
                const eventRef = feedback
                    ? this.writeFeedback(transaction, feedback, {
                          run: decided.run,
                          runId: runRef.id,
                          cardId,
                          now,
                      })
                    : null;
                transaction.update(cardRef, {
                    ...decided.card,
                    activeRunId: runRef.id,
                    activeRun: activeRunDocument(queuedRun(runRef.id, null)),
                    ...(eventRef && feedback?.attachments.length
                        ? { attachmentEventId: eventRef.id }
                        : {}),
                });
                for (const upload of claimed) {
                    transaction.delete(upload);
                }
                bumpBoardInTransaction(
                    transaction,
                    this.db,
                    decided.run.boardId,
                    { now, activeRuns: 1 }
                );
                return { ok: true, cardId, runId: runRef.id };
            }
        );
    }

    /**
     * Creates a discovery and its run together, unless the board already has one queued or
     * running. The live run counts for the board's quota but changes no card, so the board
     * revision stays.
     */
    async enqueueDiscovery(input: {
        discovery: NewDiscovery;
        run: Omit<NewRun, "discoveryId" | "auditId" | "kind" | "branch">;
        now: Date;
    }): Promise<EnqueueDiscoveryResult> {
        const { now } = input;
        const discoveryRef = this.db.collection(DISCOVERY_TABLE).doc();
        const runRef = this.db.collection(this.table).doc();
        const liveQuery = this.db
            .collection(DISCOVERY_TABLE)
            .where("boardId", "==", input.discovery.boardId);
        return await this.db.runTransaction(
            async (transaction): Promise<EnqueueDiscoveryResult> => {
                const existing = await transaction.get(liveQuery);
                const running = existing.docs.some((docSnap) => {
                    const data = docSnap.data();
                    return (
                        data.deletedAt == null &&
                        (data.status === "queued" || data.status === "running")
                    );
                });
                if (running) {
                    return {
                        ok: false,
                        code: "DISCOVERY_ALREADY_RUNNING",
                        status: HTTP_STATUS.CONFLICT,
                    };
                }
                const document = newDiscoveryDocument(
                    input.discovery,
                    { runId: runRef.id },
                    now
                );
                transaction.set(
                    runRef,
                    newRunDocument(
                        {
                            ...input.run,
                            kind: "discovery",
                            discoveryId: discoveryRef.id,
                            auditId: null,
                            branch: `discovery/${discoveryRef.id}`,
                        },
                        now
                    )
                );
                transaction.set(discoveryRef, document);
                bumpBoardInTransaction(
                    transaction,
                    this.db,
                    input.discovery.boardId,
                    { now, activeRuns: 1, revise: false }
                );
                return {
                    ok: true,
                    discovery: discoveryMapper.toDTO({
                        id: discoveryRef.id,
                        ...document,
                    }),
                    runId: runRef.id,
                };
            }
        );
    }

    /**
     * Closes a live discovery run and the discovery with it. A run that is no longer live is
     * left alone, which is what makes a repeated result harmless.
     */
    async finishDiscovery(input: {
        runId: string;
        close: RunClose;
        summary: string | null;
        now: Date;
    }): Promise<FinishDiscoveryResult> {
        if (!isUsableDocumentId(input.runId)) {
            return { ignored: true };
        }
        const { now, close } = input;
        const runRef = this.db.collection(this.table).doc(input.runId);
        return await this.db.runTransaction(
            async (transaction): Promise<FinishDiscoveryResult> => {
                const runSnap = await transaction.get(runRef);
                const runData = runSnap.data();
                if (!(runSnap.exists && runData && runData.active === true)) {
                    return { ignored: true };
                }
                const run = this.toDTO(runSnap.id, runData);
                transaction.update(runRef, {
                    ...close,
                    active: false,
                    finishedAt: now,
                    updatedAt: now,
                });
                if (run.discoveryId !== null) {
                    transaction.update(
                        this.db
                            .collection(DISCOVERY_TABLE)
                            .doc(run.discoveryId),
                        {
                            status:
                                close.outcome === "success" ? "done" : "failed",
                            endReason: close.endReason,
                            summary: input.summary,
                            activeRunId: null,
                            finishedAt: now,
                            updatedAt: now,
                        }
                    );
                }
                bumpBoardInTransaction(transaction, this.db, run.boardId, {
                    now,
                    activeRuns: -1,
                    revise: false,
                });
                return { ignored: false, discoveryId: run.discoveryId };
            }
        );
    }

    /**
     * Creates a backlog audit and its run together, unless the board already has one queued,
     * running or with its pull request still open. Like a discovery, it changes no card, so
     * the board revision stays.
     */
    async enqueueBacklogAudit(input: {
        audit: NewBacklogAudit;
        run: Omit<NewRun, "discoveryId" | "auditId" | "kind" | "branch">;
        now: Date;
    }): Promise<EnqueueBacklogAuditResult> {
        const { now } = input;
        const auditRef = this.db.collection(BACKLOG_AUDIT_TABLE).doc();
        const runRef = this.db.collection(this.table).doc();
        const branch = backlogAuditBranch(auditRef.id, now);
        const liveQuery = this.db
            .collection(BACKLOG_AUDIT_TABLE)
            .where("boardId", "==", input.audit.boardId);
        return await this.db.runTransaction(
            async (transaction): Promise<EnqueueBacklogAuditResult> => {
                const existing = await transaction.get(liveQuery);
                const live = existing.docs.some((docSnap) => {
                    const data = docSnap.data();
                    return (
                        data.deletedAt == null &&
                        isBacklogAuditLive(data.status as BacklogAuditStatus)
                    );
                });
                if (live) {
                    return {
                        ok: false,
                        code: "BACKLOG_AUDIT_ALREADY_ACTIVE",
                        status: HTTP_STATUS.CONFLICT,
                    };
                }
                const document = newBacklogAuditDocument(
                    input.audit,
                    { runId: runRef.id, branch },
                    now
                );
                transaction.set(
                    runRef,
                    newRunDocument(
                        {
                            ...input.run,
                            kind: "audit",
                            discoveryId: null,
                            auditId: auditRef.id,
                            branch,
                        },
                        now
                    )
                );
                transaction.set(auditRef, document);
                bumpBoardInTransaction(
                    transaction,
                    this.db,
                    input.audit.boardId,
                    { now, activeRuns: 1, revise: false }
                );
                return {
                    ok: true,
                    audit: backlogAuditMapper.toDTO({
                        id: auditRef.id,
                        ...document,
                    }),
                    runId: runRef.id,
                };
            }
        );
    }

    /** The cycle a run belongs to, for the readers that only hold this repository. */
    async findCycleOfRun(cycleId: string): Promise<CycleRecord | null> {
        if (!isUsableDocumentId(cycleId)) {
            return null;
        }
        const snapshot = await this.db
            .collection(CYCLE_TABLE)
            .doc(cycleId)
            .get();
        const data = snapshot.data();
        return data ? cycleMapper.toDTO({ id: cycleId, ...data }) : null;
    }

    /**
     * Queues the run of a cycle's own branch and records it on the cycle, in one transaction.
     * It starts already running, for the creator's local runner. Answers `null` when the cycle
     * already has a live run or no branch, so two callers cannot queue two.
     */
    async enqueueCycleRun(input: {
        cycleId: string;
        run: NewRun;
        /** The item that leaves the queue to be measured by this run. */
        measuring: string | null;
        deadlineMs: number;
        now: Date;
    }): Promise<string | null> {
        const { cycleId, run, measuring, now } = input;
        const runRef = this.db.collection(this.table).doc();
        const cycleRef = this.db.collection(CYCLE_TABLE).doc(cycleId);
        return await this.db.runTransaction(async (transaction) => {
            const cycle = cycleMapper.toDTO({
                id: cycleId,
                ...(await transaction.get(cycleRef)).data(),
            });
            if (!cycle.branch || cycle.branch.activeRunId !== null) {
                return null;
            }
            transaction.set(runRef, {
                ...newRunDocument(run, now),
                executor: "local",
                status: "running",
                startedAt: now,
                deadlineAt: new Date(now.getTime() + input.deadlineMs),
            });
            transaction.update(cycleRef, {
                "branch.activeRunId": runRef.id,
                items: cycleItemsDocument(
                    cycle.items.map((item) =>
                        item.slug === measuring && item.integration
                            ? {
                                  ...item,
                                  integration: {
                                      ...item.integration,
                                      step: "measuring",
                                  },
                              }
                            : item
                    )
                ),
                updatedAt: now,
            });
            bumpBoardInTransaction(transaction, this.db, run.boardId, {
                now,
                activeRuns: 1,
            });
            return runRef.id;
        });
    }

    /**
     * Closes a live run of a cycle and frees the cycle for the next one. A task still being
     * measured goes back to the queue. A run that is no longer live is left alone.
     */
    async settleCycleRun(input: {
        runId: string;
        close: RunClose;
        /** What a measurement decided about its task, written with the end of the run. */
        measured?: {
            item: Partial<CycleItemRecord>;
            card?: { id: string; cycleWork: CardCycleWork };
        };
        /** The run ended with nothing measured and it was not the runner's absence. */
        unmeasured?: boolean;
        now: Date;
    }): Promise<
        | { ignored: true }
        | {
              ignored: false;
              cycleId: string;
              /** How many runs of this same work ended with nothing measured. */
              failed: { slug: string | null; times: number } | null;
          }
    > {
        if (!isUsableDocumentId(input.runId)) {
            return { ignored: true };
        }
        const { now } = input;
        const runRef = this.db.collection(this.table).doc(input.runId);
        return await this.db.runTransaction(async (transaction) => {
            const runData = (await transaction.get(runRef)).data();
            if (!runData || runData.active !== true) {
                return { ignored: true as const };
            }
            const run = this.toDTO(input.runId, runData);
            const cycleId = run.cycleId ?? "";
            const cycleRef = this.db.collection(CYCLE_TABLE).doc(cycleId);
            const cycle = cycleMapper.toDTO({
                id: cycleId,
                ...(await transaction.get(cycleRef)).data(),
            });
            transaction.update(runRef, {
                ...input.close,
                active: false,
                finishedAt: now,
                updatedAt: now,
            });
            const live = cycle.branch?.activeRunId === input.runId;
            const ended = live
                ? endedCycleWork(cycle, run, {
                      patch: input.measured?.item,
                      unmeasured: input.unmeasured === true,
                  })
                : null;
            if (ended) {
                transaction.update(cycleRef, {
                    ...ended.update,
                    updatedAt: now,
                });
            }
            const card = live ? input.measured?.card : undefined;
            if (card) {
                transaction.update(this.cardRef(card.id), {
                    cycleWork: card.cycleWork,
                    state: "idle",
                    updatedAt: now,
                });
            }
            const failed = ended?.failed ?? null;
            bumpBoardInTransaction(transaction, this.db, run.boardId, {
                now,
                activeRuns: -1,
            });
            return { ignored: false as const, cycleId, failed };
        });
    }

    /**
     * Closes a live audit run and the audit with it, in one transaction. A run that is no
     * longer live is left alone, which is what makes a repeated result harmless.
     */
    async finishBacklogAudit(input: {
        runId: string;
        close: RunClose;
        summary: string | null;
        result: BacklogAuditRunResult;
        now: Date;
    }): Promise<FinishBacklogAuditResult> {
        if (!isUsableDocumentId(input.runId)) {
            return { ignored: true };
        }
        const { now, close, result } = input;
        const runRef = this.db.collection(this.table).doc(input.runId);
        return await this.db.runTransaction(
            async (transaction): Promise<FinishBacklogAuditResult> => {
                const runSnap = await transaction.get(runRef);
                const runData = runSnap.data();
                if (!(runSnap.exists && runData && runData.active === true)) {
                    return { ignored: true };
                }
                const run = this.toDTO(runSnap.id, runData);
                transaction.update(runRef, {
                    ...close,
                    active: false,
                    finishedAt: now,
                    updatedAt: now,
                });
                if (run.auditId !== null) {
                    transaction.update(
                        this.db
                            .collection(BACKLOG_AUDIT_TABLE)
                            .doc(run.auditId),
                        {
                            status: result.status,
                            endReason: close.endReason,
                            summary: input.summary,
                            pullRequest: result.pullRequest,
                            pullRequestError: result.pullRequestError,
                            pullRequestCheckedAt: result.pullRequest
                                ? now
                                : null,
                            activeRunId: null,
                            finishedAt: now,
                            updatedAt: now,
                        }
                    );
                }
                bumpBoardInTransaction(transaction, this.db, run.boardId, {
                    now,
                    activeRuns: -1,
                    revise: false,
                });
                return { ignored: false, auditId: run.auditId };
            }
        );
    }

    /**
     * Queues the run that adapts a repository's pipeline to its stack and records it on the
     * setup, in one transaction. It starts already running, for the owner's local runner to
     * claim: with no board there is nothing to promote it. Answers `null` when the setup
     * already has a run.
     */
    async enqueueRepoSetup(input: {
        setup: Pick<RepoSetupRecord, "id" | "userId" | "branch">;
        deadlineMs: number;
        maxTurns: number;
        now: Date;
    }): Promise<string | null> {
        const { setup, now } = input;
        const runRef = this.db.collection(this.table).doc();
        const setupRef = this.db.collection(REPO_SETUP_TABLE).doc(setup.id);
        return await this.db.runTransaction(async (transaction) => {
            if ((await transaction.get(setupRef)).data()?.runId) {
                return null;
            }
            const stage = REPO_SETUP_ADAPT_STAGE;
            transaction.set(runRef, {
                ...newRunDocument(
                    {
                        kind: "setup",
                        discoveryId: null,
                        auditId: null,
                        boardId: "",
                        cardId: "",
                        slug: "",
                        stageKey: stage.key,
                        command: stage.command,
                        agent: null,
                        model: stage.model,
                        effort: stage.effort,
                        maxTurns: input.maxTurns,
                        branch: setup.branch,
                        trigger: "repo_setup",
                        triggeredBy: { userId: setup.userId, login: "" },
                        cycleId: null,
                        requestedExecutor: "local",
                        modelOverride: null,
                        verify: null,
                    },
                    now
                ),
                setupId: setup.id,
                executor: "local",
                status: "running",
                startedAt: now,
                deadlineAt: new Date(now.getTime() + input.deadlineMs),
            });
            transaction.update(setupRef, {
                runId: runRef.id,
                status: "adapting",
                updatedAt: now,
            });
            return runRef.id;
        });
    }

    /**
     * Closes a live setup run and moves its setup in the same transaction. A run that is no
     * longer live is left alone, which is what makes a repeated result harmless.
     */
    async finishRepoSetup(input: {
        runId: string;
        close: RunClose;
        setup: Record<string, unknown>;
        now: Date;
    }): Promise<FinishRepoSetupResult> {
        if (!isUsableDocumentId(input.runId)) {
            return { ignored: true };
        }
        const { now, close } = input;
        const runRef = this.db.collection(this.table).doc(input.runId);
        return await this.db.runTransaction(
            async (transaction): Promise<FinishRepoSetupResult> => {
                const runSnap = await transaction.get(runRef);
                const runData = runSnap.data();
                if (!(runSnap.exists && runData && runData.active === true)) {
                    return { ignored: true };
                }
                const run = this.toDTO(runSnap.id, runData);
                transaction.update(runRef, {
                    ...close,
                    active: false,
                    finishedAt: now,
                    updatedAt: now,
                });
                if (run.setupId !== null) {
                    transaction.update(
                        this.db.collection(REPO_SETUP_TABLE).doc(run.setupId),
                        { ...input.setup, updatedAt: now }
                    );
                }
                return { ignored: false, setupId: run.setupId };
            }
        );
    }

    /**
     * Closes a live run and moves its card as `plan` decides, creating the next run when the
     * card goes on to another stage. A run that is no longer live is left alone, which is
     * what makes a repeated result harmless.
     */
    async finishOnCard(input: {
        runId: string;
        close: RunClose;
        /** The stage report; the card keeps it, cut short, to say why the run ended. */
        summary?: string | null;
        stageResult?: StageResult | null;
        split?: SplitPart[] | null;
        plan: (
            card: CardRecord,
            run: RunRecord,
            cycle: CycleRecord | null
        ) => CompletionPlan;
        config: BoardDTO["config"];
        now: Date;
    }): Promise<FinishResult> {
        if (!isUsableDocumentId(input.runId)) {
            return { ignored: true };
        }
        const { now, close } = input;
        const runRef = this.db.collection(this.table).doc(input.runId);
        const nextRef = this.db.collection(this.table).doc();
        return await this.db.runTransaction(
            async (transaction): Promise<FinishResult> => {
                const runSnap = await transaction.get(runRef);
                const runData = runSnap.data();
                if (!(runSnap.exists && runData && runData.active === true)) {
                    return { ignored: true };
                }
                const run = this.toDTO(runSnap.id, runData);
                const cardRef = this.cardRef(run.cardId);
                const card = liveCard(await transaction.get(cardRef));
                const cycle =
                    card?.cycleId == null
                        ? null
                        : await this.readCycle(transaction, card.cycleId);

                transaction.update(runRef, {
                    ...close,
                    active: false,
                    finishedAt: now,
                    lastAction: null,
                    updatedAt: now,
                });
                markPendingUndelivered(transaction, this.db, {
                    pendingMessages: run.pendingMessages,
                    now,
                });
                if (card === null || card.activeRunId !== run.id) {
                    bumpBoardInTransaction(transaction, this.db, run.boardId, {
                        now,
                        activeRuns: -1,
                        revise: false,
                    });
                    return {
                        ignored: false,
                        cardId: run.cardId,
                        lane: card?.lane ?? "stage",
                        retries: card?.retries ?? 0,
                        nextRunId: null,
                        next: null,
                        nextNotBefore: null,
                        cycle: null,
                    };
                }

                return this.applyCompletion(transaction, {
                    card,
                    run,
                    cycle,
                    planned: input.plan(card, run, cycle),
                    close,
                    summary: input.summary ?? null,
                    stageResult: input.stageResult ?? null,
                    split: input.split,
                    config: input.config,
                    nextRef,
                    now,
                });
            }
        );
    }

    /** The writes of `finishOnCard` once the plan is decided on the card it read. */
    private applyCompletion(
        transaction: Transaction,
        input: {
            card: CardRecord;
            run: RunRecord;
            cycle: CycleRecord | null;
            planned: CompletionPlan;
            close: RunClose;
            summary: string | null;
            stageResult: StageResult | null;
            split?: SplitPart[] | null;
            config: BoardDTO["config"];
            nextRef: DocumentReference;
            now: Date;
        }
    ): FinishResult {
        const { card, run, cycle, planned, now } = input;
        const { pullRequest, discard, ...position } = planned.card;
        // A cycle document that is gone cannot hold the card either.
        const leavesCycle =
            card.cycleId !== null &&
            (cycle === null || planned.cycleItem !== null);
        const next = planned.next;
        const nextNotBefore = nextRunStart(planned, position.retries, now);
        const { resume, continuation, timeoutResumes } = resumeForNext(run, {
            next,
            endReason: input.close.endReason,
            nextNotBefore,
            now,
        });
        if (next !== null) {
            transaction.set(
                input.nextRef,
                newRunDocument(
                    newRunFor({
                        card,
                        stage: next.stage,
                        config: input.config,
                        branch: run.branch,
                        trigger: next.trigger,
                        by: run.triggeredBy,
                        cycleId: leavesCycle ? null : card.cycleId,
                        requestedExecutor: nextRequestedExecutor({
                            trigger: next.trigger,
                            stageKey: next.stage.key,
                            previous: run.requestedExecutor,
                            cyclePlan: cyclePlanOf(card, cycle, leavesCycle),
                        }),
                        modelChoice: inheritedModelOverride(
                            next.trigger,
                            run.modelOverride
                        ),
                        command: next.command,
                        continuation,
                        timeoutResumes,
                        previousRunId: run.id,
                    }),
                    now,
                    nextNotBefore
                )
            );
        }
        const nextRunId = next === null ? null : input.nextRef.id;
        const moved =
            position.lane !== card.lane || position.stageKey !== card.stageKey;
        transaction.update(this.cardRef(card.id), {
            ...position,
            activeRunId: nextRunId,
            activeRun: queuedRunDocument(
                nextRunId,
                nextNotBefore,
                next?.trigger === "usage_limit",
                continuation
            ),
            ...(nextRunId === null ? {} : { pendingAsk: null }),
            lastRun: lastRunOf(run, input.close, now, input.summary),
            ...stageResultPatch(run.stageKey, input.stageResult, now),
            ...splitPatch(run.id, input.split),
            ...(moved ? { movedAt: now } : {}),
            ...pullRequestPatch(pullRequest),
            ...discardPatch(discard, position.lane),
            ...(leavesCycle ? { cycleId: null } : {}),
            updatedAt: now,
        });
        bumpBoardInTransaction(transaction, this.db, run.boardId, {
            now,
            activeRuns: nextRunId === null ? -1 : 0,
        });
        return {
            ignored: false,
            cardId: run.cardId,
            lane: position.lane,
            retries: position.retries,
            nextRunId,
            next: finishedNextRun(next, nextRunId, run),
            nextNotBefore,
            resume,
            cycle:
                cycle !== null && planned.cycleItem !== null
                    ? { id: cycle.id, result: planned.cycleItem }
                    : null,
            discard:
                discard !== undefined && planned.discard !== undefined
                    ? { phase: planned.discard, record: discard }
                    : null,
        };
    }

    /** A person interrupting a run: the card stays in its column, idle, with who stopped it. */
    async stopOnCard(
        cardId: string,
        by: RunPerson,
        now: Date
    ): Promise<StopResult> {
        if (!isUsableDocumentId(cardId)) {
            return {
                ok: false,
                code: "CARD_NOT_FOUND",
                status: HTTP_STATUS.NOT_FOUND,
            };
        }
        const cardRef = this.cardRef(cardId);
        return await this.db.runTransaction(
            async (transaction): Promise<StopResult> => {
                const card = liveCard(await transaction.get(cardRef));
                if (card === null) {
                    return {
                        ok: false,
                        code: "CARD_NOT_FOUND",
                        status: HTTP_STATUS.NOT_FOUND,
                    };
                }
                if (card.activeRunId === null) {
                    return {
                        ok: false,
                        code: "CARD_RUN_NOT_ACTIVE",
                        status: HTTP_STATUS.CONFLICT,
                    };
                }
                const runRef = this.db
                    .collection(this.table)
                    .doc(card.activeRunId);
                const runSnap = await transaction.get(runRef);
                const close: RunClose = {
                    status: "stopped",
                    outcome: null,
                    endReason: "stopped",
                    stoppedBy: by,
                };
                const closesLiveRun = runSnap.data()?.active === true;
                if (closesLiveRun) {
                    const { pendingMessages } = this.toDTO(
                        runSnap.id,
                        runSnap.data() ?? {}
                    );
                    markPendingUndelivered(transaction, this.db, {
                        pendingMessages,
                        now,
                    });
                }
                if (runSnap.exists) {
                    transaction.update(runRef, {
                        ...close,
                        active: false,
                        finishedAt: now,
                        lastAction: null,
                        updatedAt: now,
                    });
                }
                transaction.update(cardRef, {
                    state: "idle",
                    activeRunId: null,
                    activeRun: null,
                    cycleId: null,
                    lastRun: lastRunOf(
                        { id: card.activeRunId, stageKey: card.stageKey ?? "" },
                        close,
                        now
                    ),
                    updatedAt: now,
                });
                bumpBoardInTransaction(transaction, this.db, card.boardId, {
                    now,
                    activeRuns: closesLiveRun ? -1 : 0,
                });
                return {
                    ok: true,
                    cardId,
                    runId: card.activeRunId,
                    cycleId: card.cycleId,
                };
            }
        );
    }

    /**
     * A person starting now a run that waits for its time, before any runner took it. The
     * stage time counts from now, because a run promoted early counted it from its wait's end.
     */
    async startNow(input: {
        cardId: string;
        by: RunPerson;
        now: Date;
        stageTimeoutMinutes: number;
    }): Promise<OrchestratorRefusal | { ok: true; queued: boolean }> {
        const { cardId, by, now } = input;
        if (!isUsableDocumentId(cardId)) {
            return refuse("CARD_NOT_FOUND", HTTP_STATUS.NOT_FOUND);
        }
        const cardRef = this.cardRef(cardId);
        return await this.db.runTransaction(async (transaction) => {
            const card = liveCard(await transaction.get(cardRef));
            if (card === null) {
                return refuse("CARD_NOT_FOUND", HTTP_STATUS.NOT_FOUND);
            }
            if (card.activeRunId === null) {
                return refuse("CARD_RUN_NOT_ACTIVE", HTTP_STATUS.CONFLICT);
            }
            const runRef = this.db.collection(this.table).doc(card.activeRunId);
            const runSnap = await transaction.get(runRef);
            const runData = runSnap.data();
            if (!(runSnap.exists && runData && runData.active === true)) {
                return refuse("CARD_RUN_NOT_ACTIVE", HTTP_STATUS.CONFLICT);
            }
            const run = this.toDTO(runSnap.id, runData);
            const refusal = startNowRefusal(run, by, now);
            if (refusal !== null) {
                return refusal;
            }
            const deadlineAt = new Date(
                now.getTime() + input.stageTimeoutMinutes * MS_PER_MINUTE
            );
            // A resumed run is released to other runners counting from when it may start.
            transaction.update(runRef, {
                notBefore: now,
                ...(run.status === "running" ? { deadlineAt } : {}),
                updatedAt: now,
            });
            transaction.update(cardRef, {
                "activeRun.notBefore": null,
                "activeRun.waitsForUsageLimit": false,
                updatedAt: now,
            });
            bumpBoardInTransaction(transaction, this.db, card.boardId, {
                now,
            });
            return { ok: true, queued: run.status === "queued" };
        });
    }

    /**
     * Starts the queued runs `pick` chooses. The transaction reads and writes the board
     * document, so two promotions of the same board run one after the other and never fill
     * the same slot twice.
     */
    async promote(input: {
        boardId: string;
        pick: (
            runs: RunRecord[],
            board: BoardDTO,
            held: { pausedCycleId: string | null }
        ) => RunRecord[];
        executorFor: (run: RunRecord) => StageExecutorKind | null;
        /** From when the stage timeout counts: now, or the later start of a retry. */
        deadlineFor: (startedAt: Date, board: BoardDTO) => Date;
        now: Date;
    }): Promise<RunRecord[]> {
        const { now } = input;
        const boardRef = this.db.collection(BOARD_TABLE).doc(input.boardId);
        const activeQuery = this.db
            .collection(this.table)
            .where("boardId", "==", input.boardId)
            .where("active", "==", true);
        return await this.db.runTransaction(async (transaction) => {
            const boardSnap = await transaction.get(boardRef);
            const boardData = boardSnap.data();
            if (!(boardSnap.exists && boardData)) {
                return [];
            }
            const board = boardMapper.toDTO({ id: boardSnap.id, ...boardData });
            const runs = (await transaction.get(activeQuery)).docs.map(
                (docSnap) => this.toDTO(docSnap.id, docSnap.data())
            );
            const picked = input.pick(runs, board, {
                pausedCycleId: pausedCycleIdOf(boardData),
            });
            if (picked.length === 0) {
                return [];
            }
            bumpBoardInTransaction(transaction, this.db, input.boardId, {
                now,
                extra: { runsPumpedAt: now, activeRunCount: runs.length },
            });
            const started = picked.map(
                (run): RunRecord => ({
                    ...run,
                    status: "running",
                    executor: input.executorFor(run),
                    startedAt: now.toISOString(),
                    deadlineAt: input
                        .deadlineFor(startOf(run, now), board)
                        .toISOString(),
                })
            );
            for (const run of started) {
                transaction.update(this.db.collection(this.table).doc(run.id), {
                    status: "running",
                    executor: run.executor,
                    startedAt: now,
                    deadlineAt: new Date(run.deadlineAt as string),
                    updatedAt: now,
                });
                if (run.kind === "card") {
                    transaction.update(this.cardRef(run.cardId), {
                        state: "running",
                        activeRun: activeRunDocument(promotedRun(run)),
                        updatedAt: now,
                    });
                    continue;
                }
                const parent = this.cardlessParentRef(run);
                if (parent !== null) {
                    transaction.update(parent, {
                        status: "running",
                        startedAt: now,
                        updatedAt: now,
                    });
                }
            }
            return started;
        });
    }

    /** The discovery or audit a run without a card works for, `null` when the run lost its link. */
    private cardlessParentRef(run: RunRecord): DocumentReference | null {
        const [table, id] =
            run.kind === "audit"
                ? [BACKLOG_AUDIT_TABLE, run.auditId]
                : [DISCOVERY_TABLE, run.discoveryId];
        return id === null ? null : this.db.collection(table).doc(id);
    }
}

export const runRepository = new RunRepository();
