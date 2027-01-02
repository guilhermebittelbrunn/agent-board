import {
    type CardPullRequest,
    type CycleAdvance,
    type CycleBranchPhase,
    type CycleQueueChange,
    type CycleState,
    cycleBranchPhaseAfter,
    cycleBusySlugs,
    holdsCycleLock,
    isCycleActive,
    isCycleDriving,
    MAX_CYCLE_QUEUE_CHANGES,
    type RunPerson,
    stopCycleItems,
} from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { DocumentSnapshot, Transaction } from "firebase-admin/firestore";
import type { OrchestratorRefusal } from "@/(shared)/lib/orchestrator/decide";
import { isUsableDocumentId } from "@/(shared)/lib/pagination";
import db from "../infra/database";
import {
    CYCLE_TABLE,
    type CycleItemRecord,
    type CycleRecord,
    cycleBranchDocument,
    cycleItemsDocument,
    cycleMapper,
    cycleQueueChangesDocument,
} from "../mappers/cycle.mapper";
import { BaseRepository } from "./base.repository";
import { bumpBoardInTransaction } from "./board-revision";

const BOARD_TABLE = "board";

export type NewCycle = Pick<
    CycleRecord,
    "boardId" | "options" | "executorPlan" | "items" | "startedBy" | "origin"
>;

export type CreateCycleResult =
    | OrchestratorRefusal
    | { ok: true; cycle: CycleRecord };

export type CycleAdvanceResult = {
    cycle: CycleRecord;
    start: string[];
    ended: boolean;
};

export type QueueEditDecision =
    | OrchestratorRefusal
    | {
          ok: true;
          advanced: CycleAdvance<CycleItemRecord>;
          change: CycleQueueChange;
      };

export type EditCycleQueueResult =
    | OrchestratorRefusal
    | ({ ok: true } & CycleAdvanceResult);

export type StopCycleResult =
    | OrchestratorRefusal
    | { ok: true; cycle: CycleRecord; wasRunning: boolean };

export type PauseCycleResult =
    | OrchestratorRefusal
    | { ok: true; cycle: CycleRecord; changed: boolean };

const byNewest = (left: CycleRecord, right: CycleRecord): number =>
    right.createdAt.localeCompare(left.createdAt) ||
    right.id.localeCompare(left.id);

const notFound = (): OrchestratorRefusal => ({
    ok: false,
    code: "CYCLE_NOT_FOUND",
    status: HTTP_STATUS.NOT_FOUND,
});

/** Pausing, resuming and editing the queue only apply to a running or paused cycle. */
function notDrivingRefusal(
    stored: Pick<CycleRecord, "status">
): OrchestratorRefusal | null {
    if (stored.status === "queued") {
        return {
            ok: false,
            code: "CYCLE_NOT_STARTED",
            status: HTTP_STATUS.CONFLICT,
        };
    }
    return isCycleDriving(stored.status)
        ? null
        : {
              ok: false,
              code: "CYCLE_NOT_ACTIVE",
              status: HTTP_STATUS.CONFLICT,
          };
}

const releasedLocks = (boardSnap: DocumentSnapshot, cycleId: string) => ({
    ...(boardSnap.data()?.runningCycleId === cycleId
        ? { runningCycleId: null }
        : {}),
    ...(boardSnap.data()?.pausedCycleId === cycleId
        ? { pausedCycleId: null }
        : {}),
});

/** `undefined` leaves the stored phase alone. */
const withPhase = (
    branch: CycleRecord["branch"],
    phase: CycleBranchPhase | undefined
): CycleRecord["branch"] => (branch && phase ? { ...branch, phase } : branch);

const branchPhasePatch = (
    stored: Pick<CycleRecord, "branch">,
    phase: CycleBranchPhase | undefined
) =>
    phase && stored.branch && phase !== stored.branch.phase
        ? { "branch.phase": phase }
        : {};

/**
 * A board runs one cycle at a time. `runningCycleId` on the board document is the lock: the
 * transactions that create, advance and stop a cycle read and write it, so two cycles cannot
 * both start, and the next one in the queue starts exactly once.
 */
class CycleRepository extends BaseRepository<CycleRecord> {
    constructor() {
        super(db, CYCLE_TABLE, cycleMapper);
    }

    private boardRef(boardId: string) {
        return this.db.collection(BOARD_TABLE).doc(boardId);
    }

    private live(snapshot: DocumentSnapshot): CycleRecord | null {
        const data = snapshot.data();
        if (!(snapshot.exists && data) || data.deletedAt != null) {
            return null;
        }
        return this.toDTO(snapshot.id, data);
    }

    private boardQuery(boardId: string) {
        return this.db.collection(this.table).where("boardId", "==", boardId);
    }

    private async readBoardCycles(
        transaction: Transaction,
        boardId: string
    ): Promise<CycleRecord[]> {
        const snapshot = await transaction.get(this.boardQuery(boardId));
        return snapshot.docs
            .map((docSnap) => this.live(docSnap))
            .filter((cycle): cycle is CycleRecord => cycle !== null);
    }

    /** Equality on `boardId` only, so no composite index; a board keeps tens of cycles. */
    async listByBoard(boardId: string): Promise<CycleRecord[]> {
        const snapshot = await this.boardQuery(boardId).get();
        return snapshot.docs
            .map((docSnap) => this.live(docSnap))
            .filter((cycle): cycle is CycleRecord => cycle !== null)
            .sort(byNewest);
    }

    async findInBoard(
        boardId: string,
        cycleId: string
    ): Promise<CycleRecord | null> {
        const cycle = await this.findById(cycleId);
        return cycle?.boardId === boardId && cycle.deletedAt === null
            ? cycle
            : null;
    }

    /**
     * Stores a cycle running when the board has none, queued otherwise. A slug already in an
     * active cycle is refused inside the same transaction, so two cycles cannot share a card.
     */
    async createOnBoard(input: {
        cycle: NewCycle;
        now: Date;
    }): Promise<CreateCycleResult> {
        const { cycle, now } = input;
        const boardRef = this.boardRef(cycle.boardId);
        const cycleRef = this.db.collection(this.table).doc();
        return await this.db.runTransaction(
            async (transaction): Promise<CreateCycleResult> => {
                const boardSnap = await transaction.get(boardRef);
                if (!boardSnap.exists) {
                    return {
                        ok: false,
                        code: "BOARD_NOT_FOUND",
                        status: HTTP_STATUS.NOT_FOUND,
                    };
                }
                const active = (
                    await this.readBoardCycles(transaction, cycle.boardId)
                ).filter((stored) => isCycleActive(stored.status));
                const busy = cycleBusySlugs(active);
                if (cycle.items.some((item) => busy.has(item.slug))) {
                    return {
                        ok: false,
                        code: "CYCLE_SPEC_BUSY",
                        status: HTTP_STATUS.CONFLICT,
                    };
                }
                const lockId = boardSnap.data()?.runningCycleId ?? null;
                const lockHeld = active.some(
                    (stored) => stored.id === lockId && holdsCycleLock(stored)
                );
                const status = lockHeld ? "queued" : "running";
                const document = {
                    ...cycle,
                    items: cycleItemsDocument(cycle.items),
                    status,
                    endReason: null,
                    stoppedBy: null,
                    queueChanges: [],
                    startedAt: lockHeld ? null : now,
                    finishedAt: null,
                    createdAt: now,
                    updatedAt: now,
                    deletedAt: null,
                };
                transaction.set(cycleRef, document);
                bumpBoardInTransaction(transaction, this.db, cycle.boardId, {
                    now,
                    extra: lockHeld ? {} : { runningCycleId: cycleRef.id },
                });
                return {
                    ok: true,
                    cycle: this.toDTO(cycleRef.id, document),
                };
            }
        );
    }

    /**
     * Applies `decide` to the stored cycle and writes what it returns. When the cycle ends,
     * the board's lock is released in the same transaction.
     */
    async applyAdvance(
        cycleId: string,
        decide: (
            cycle: CycleState<CycleItemRecord>
        ) => CycleAdvance<CycleItemRecord>,
        now: Date
    ): Promise<CycleAdvanceResult | null> {
        if (!isUsableDocumentId(cycleId)) {
            return null;
        }
        const cycleRef = this.db.collection(this.table).doc(cycleId);
        return await this.db.runTransaction(async (transaction) => {
            const stored = this.live(await transaction.get(cycleRef));
            if (stored === null) {
                return null;
            }
            const boardRef = this.boardRef(stored.boardId);
            const boardSnap = await transaction.get(boardRef);
            return this.writeAdvance(transaction, {
                stored,
                boardSnap,
                advanced: decide(stored),
                now,
            });
        });
    }

    private writeAdvance(
        transaction: Transaction,
        input: {
            stored: CycleRecord;
            boardSnap: DocumentSnapshot;
            advanced: CycleAdvance<CycleItemRecord>;
            now: Date;
            queueChanges?: CycleRecord["queueChanges"];
        }
    ): CycleAdvanceResult {
        const { stored, boardSnap, advanced, now, queueChanges } = input;
        transaction.update(this.db.collection(this.table).doc(stored.id), {
            status: advanced.cycle.status,
            endReason: advanced.cycle.endReason,
            items: cycleItemsDocument(advanced.cycle.items),
            ...branchPhasePatch(stored, advanced.cycle.branch?.phase),
            ...(queueChanges
                ? { queueChanges: cycleQueueChangesDocument(queueChanges) }
                : {}),
            ...(advanced.ended ? { finishedAt: now } : {}),
            updatedAt: now,
        });
        const releasesLock =
            !holdsCycleLock(advanced.cycle) &&
            boardSnap.data()?.runningCycleId === stored.id;
        const clearsPause =
            advanced.cycle.status !== "paused" &&
            boardSnap.data()?.pausedCycleId === stored.id;
        bumpBoardInTransaction(transaction, this.db, stored.boardId, {
            now,
            extra: {
                ...(releasesLock ? { runningCycleId: null } : {}),
                ...(clearsPause ? { pausedCycleId: null } : {}),
            },
        });
        return {
            cycle: {
                ...stored,
                ...advanced.cycle,
                branch: withPhase(stored.branch, advanced.cycle.branch?.phase),
                ...(queueChanges ? { queueChanges } : {}),
                finishedAt: advanced.ended
                    ? now.toISOString()
                    : stored.finishedAt,
                updatedAt: now.toISOString(),
            },
            start: advanced.start,
            ended: advanced.ended,
        };
    }

    /**
     * Writes an edit of the queue and the advance it implies in one transaction. Advances write
     * the same document, so an item either started before the edit, which refuses it, or left
     * the queue before the advance saw it.
     */
    async editQueue(input: {
        boardId: string;
        cycleId: string;
        by: RunPerson;
        now: Date;
        decide: (cycle: CycleRecord) => QueueEditDecision;
    }): Promise<EditCycleQueueResult> {
        if (!isUsableDocumentId(input.cycleId)) {
            return notFound();
        }
        const { now } = input;
        const cycleRef = this.db.collection(this.table).doc(input.cycleId);
        return await this.db.runTransaction(
            async (transaction): Promise<EditCycleQueueResult> => {
                const stored = this.live(await transaction.get(cycleRef));
                const boardSnap = await transaction.get(
                    this.boardRef(input.boardId)
                );
                if (stored === null || stored.boardId !== input.boardId) {
                    return notFound();
                }
                const decided =
                    notDrivingRefusal(stored) ?? input.decide(stored);
                if (!decided.ok) {
                    return decided;
                }
                return {
                    ok: true,
                    ...this.writeAdvance(transaction, {
                        stored,
                        boardSnap,
                        advanced: decided.advanced,
                        now,
                        queueChanges: [
                            ...stored.queueChanges,
                            {
                                ...decided.change,
                                by: input.by,
                                at: now.toISOString(),
                            },
                        ].slice(-MAX_CYCLE_QUEUE_CHANGES),
                    }),
                };
            }
        );
    }

    /** Takes the oldest queued cycle when the board holds no running one; `null` otherwise. */
    async startNextQueued(boardId: string, now: Date): Promise<string | null> {
        const boardRef = this.boardRef(boardId);
        return await this.db.runTransaction(async (transaction) => {
            const boardSnap = await transaction.get(boardRef);
            if (!boardSnap.exists) {
                return null;
            }
            const cycles = await this.readBoardCycles(transaction, boardId);
            const lockId = boardSnap.data()?.runningCycleId ?? null;
            if (
                cycles.some(
                    (cycle) => cycle.id === lockId && holdsCycleLock(cycle)
                )
            ) {
                return null;
            }
            const next = cycles
                .filter((cycle) => cycle.status === "queued")
                .sort(
                    (left, right) =>
                        left.createdAt.localeCompare(right.createdAt) ||
                        left.id.localeCompare(right.id)
                )[0];
            if (next === undefined) {
                if (lockId !== null) {
                    transaction.update(boardRef, { runningCycleId: null });
                }
                return null;
            }
            transaction.update(this.db.collection(this.table).doc(next.id), {
                status: "running",
                startedAt: now,
                updatedAt: now,
            });
            bumpBoardInTransaction(transaction, this.db, boardId, {
                now,
                extra: { runningCycleId: next.id },
            });
            return next.id;
        });
    }

    /**
     * Ends the finishing of a cycle branch: with its pull request open, or ready with the reason it
     * could not be. Answers `null` when the branch is no longer finishing, so a repeat writes nothing.
     */
    async closeBranch(input: {
        cycleId: string;
        close:
            | { phase: "pull_request"; pullRequest: CardPullRequest }
            | { phase: "ready"; code: string };
        now: Date;
    }): Promise<CycleRecord | null> {
        if (!isUsableDocumentId(input.cycleId)) {
            return null;
        }
        const { now, close } = input;
        const cycleRef = this.db.collection(this.table).doc(input.cycleId);
        return await this.db.runTransaction(async (transaction) => {
            const stored = this.live(await transaction.get(cycleRef));
            if (stored?.branch?.phase !== "finishing") {
                return null;
            }
            const boardSnap = await transaction.get(
                this.boardRef(stored.boardId)
            );
            const error =
                close.phase === "ready"
                    ? { code: close.code, at: now.toISOString(), slugs: [] }
                    : null;
            const branch = {
                ...stored.branch,
                phase: close.phase,
                error,
                pullRequest:
                    close.phase === "pull_request"
                        ? close.pullRequest
                        : stored.branch.pullRequest,
            };
            const stopped = stored.status === "stopped";
            transaction.update(cycleRef, {
                branch: cycleBranchDocument(branch),
                status: stopped ? "stopped" : "finished",
                endReason: stopped ? stored.endReason : "completed",
                pausedAt: null,
                pausedBy: null,
                finishedAt: now,
                updatedAt: now,
            });
            bumpBoardInTransaction(transaction, this.db, stored.boardId, {
                now,
                extra: releasedLocks(boardSnap, stored.id),
            });
            return {
                ...stored,
                branch,
                status: stopped ? ("stopped" as const) : ("finished" as const),
                endReason: stopped ? stored.endReason : ("completed" as const),
                finishedAt: now.toISOString(),
                updatedAt: now.toISOString(),
            };
        });
    }

    /** Pausing a running cycle: its items finish the stage, nothing new starts. */
    async pause(input: {
        boardId: string;
        cycleId: string;
        by: RunPerson;
        now: Date;
    }): Promise<PauseCycleResult> {
        return await this.setPaused({ ...input, paused: true });
    }

    async resume(input: {
        boardId: string;
        cycleId: string;
        now: Date;
    }): Promise<PauseCycleResult> {
        return await this.setPaused({ ...input, paused: false });
    }

    private async setPaused(input: {
        boardId: string;
        cycleId: string;
        by?: RunPerson;
        now: Date;
        paused: boolean;
    }): Promise<PauseCycleResult> {
        if (!isUsableDocumentId(input.cycleId)) {
            return notFound();
        }
        const { now, paused } = input;
        const cycleRef = this.db.collection(this.table).doc(input.cycleId);
        const by = paused ? (input.by ?? null) : null;
        const status = paused ? ("paused" as const) : ("running" as const);
        const pausedAt = paused ? now : null;
        return await this.db.runTransaction(
            async (transaction): Promise<PauseCycleResult> => {
                const stored = this.live(await transaction.get(cycleRef));
                if (stored === null || stored.boardId !== input.boardId) {
                    return notFound();
                }
                const refusal = notDrivingRefusal(stored);
                if (refusal !== null) {
                    return refusal;
                }
                if ((stored.status === "paused") === paused) {
                    return { ok: true, cycle: stored, changed: false };
                }
                transaction.update(cycleRef, {
                    status,
                    pausedAt,
                    pausedBy: by,
                    updatedAt: now,
                });
                bumpBoardInTransaction(transaction, this.db, input.boardId, {
                    now,
                    extra: { pausedCycleId: paused ? stored.id : null },
                });
                return {
                    ok: true,
                    changed: true,
                    cycle: {
                        ...stored,
                        status,
                        pausedAt: pausedAt?.toISOString() ?? null,
                        pausedBy: by,
                        updatedAt: now.toISOString(),
                    },
                };
            }
        );
    }

    /** A person stopping a queued, running or paused cycle: the pending items are skipped. */
    async stop(input: {
        boardId: string;
        cycleId: string;
        by: RunPerson;
        now: Date;
    }): Promise<StopCycleResult> {
        if (!isUsableDocumentId(input.cycleId)) {
            return notFound();
        }
        const { now } = input;
        const cycleRef = this.db.collection(this.table).doc(input.cycleId);
        const boardRef = this.boardRef(input.boardId);
        return await this.db.runTransaction(
            async (transaction): Promise<StopCycleResult> => {
                const stored = this.live(await transaction.get(cycleRef));
                const boardSnap = await transaction.get(boardRef);
                if (stored === null || stored.boardId !== input.boardId) {
                    return notFound();
                }
                if (!isCycleActive(stored.status)) {
                    return {
                        ok: false,
                        code: "CYCLE_NOT_ACTIVE",
                        status: HTTP_STATUS.CONFLICT,
                    };
                }
                const items = stopCycleItems(stored.items, now.toISOString());
                const phase = cycleBranchPhaseAfter({
                    ...stored,
                    status: "stopped",
                    items,
                });
                transaction.update(cycleRef, {
                    ...branchPhasePatch(stored, phase ?? undefined),
                    pausedAt: null,
                    pausedBy: null,
                    status: "stopped",
                    endReason: "stopped",
                    stoppedBy: input.by,
                    items: cycleItemsDocument(items),
                    finishedAt: now,
                    updatedAt: now,
                });
                bumpBoardInTransaction(transaction, this.db, input.boardId, {
                    now,
                    extra: releasedLocks(boardSnap, stored.id),
                });
                return {
                    ok: true,
                    wasRunning: isCycleDriving(stored.status),
                    cycle: {
                        ...stored,
                        branch: withPhase(stored.branch, phase ?? undefined),
                        status: "stopped",
                        endReason: "stopped",
                        stoppedBy: input.by,
                        pausedAt: null,
                        pausedBy: null,
                        items,
                        finishedAt: now.toISOString(),
                        updatedAt: now.toISOString(),
                    },
                };
            }
        );
    }
}

export const cycleRepository = new CycleRepository();
