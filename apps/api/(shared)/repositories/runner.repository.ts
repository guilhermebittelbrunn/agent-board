import {
    type CardActiveRun,
    compareRunnerQueue,
    LEGACY_RUNNER_KINDS,
    RUNNER_DEFAULT_SLOTS,
    RUNNER_SEEN_WRITE_INTERVAL_MS,
    type RunnerClaimInput,
    type RunnerExit,
    type RunnerHealth,
    type RunnerResumeFailure,
    type RunnerSessionBatch,
    type RunSessionEvent,
    rerankRunnerQueue,
    runnerHealthBlocksWork,
    runnerQueueKey,
    type StageVerification,
    type StageVerifyGate,
} from "@repo/kanban-contract";
import type {
    DocumentReference,
    DocumentSnapshot,
    Transaction,
} from "firebase-admin/firestore";
import { isUsableDocumentId } from "@/(shared)/lib/pagination";
import {
    activeUsageHold,
    claimDeadline,
    deferForUsageHold,
    isRunnerAvailable,
    pickClaimable,
} from "@/(shared)/lib/runner/runner-claim";
import db from "../infra/database";
import {
    automaticResume,
    continuesOnOf,
} from "../lib/orchestrator/automatic-resume";
import { activeRunDocument, CARD_TABLE } from "../mappers/card.mapper";
import { RUN_TABLE, type RunRecord, runMapper } from "../mappers/run.mapper";
import {
    RUNNER_REGISTRATION_TABLE,
    RUNNER_TABLE,
    type RunnerRecord,
    runnerMapper,
    toRunnerTokenHash,
} from "../mappers/runner.mapper";
import { BaseRepository } from "./base.repository";
import { bumpBoardInTransaction } from "./board-revision";
import {
    readConfirmedDeliveries,
    writeConfirmedDeliveries,
} from "./comment-delivery";
import {
    runSessionRef,
    type SessionWriteResult,
    writeSessionInTransaction,
} from "./run-session.repository";

export type RunnerWithToken = {
    runner: RunnerRecord;
    tokenHash: string | null;
};

export type MintedToken = { token: string; tokenHash: string };

export type MintedRunnerToken = MintedToken & { tokenLast4: string };

export type RegisterResult =
    | { ok: true; runner: RunnerRecord; token: string }
    | { ok: false };

export type ClaimRefusal = "RUNNER_TOKEN_INVALID" | "RUNNER_REVOKED";

export type ClaimResult =
    | {
          run: RunRecord;
          token: string;
          /** Set when this runner took a run whose session another one kept. */
          abandonedRunner?: string | null;
      }
    | { run: null; userId: string }
    | { refused: ClaimRefusal };

/** The runner a token names, and how to check its secret against the stored hash. */
export type ClaimCredential = {
    runnerId: string;
    matches: (tokenHash: string | null) => boolean;
};

export type RunnerHeartbeatCheck =
    | { ok: true; run: RunRecord; sessionSeq: number | null }
    | { ok: false; code: "RUNNER_RUN_MISMATCH" };

export type RunnerHeartbeatWrite = {
    turns: number;
    permissionDenials?: number;
    session?: RunnerSessionBatch;
    verification?: StageVerification;
    delivered?: string[];
};

export type RunnerFinishWrite = {
    turns: number;
    sandboxed: boolean | null;
    sessionId: string | null;
    worktreeKept: boolean;
    exit?: RunnerExit;
    resumeFailed?: RunnerResumeFailure;
    permissionDenials?: number;
    session?: RunnerSessionBatch;
    delivered?: string[];
};

export type KeptResume =
    | "linked"
    | "window_expired"
    | "timeout_ceiling"
    | "kept";

export type RunnerFinishResult =
    | {
          ok: true;
          run: RunRecord;
          recorded: boolean;
          /** What the kept folder is worth to the run that follows this one. */
          resume?: KeptResume | null;
      }
    | { ok: false; code: "RUNNER_RUN_MISMATCH" };

function liveRow(snapshot: DocumentSnapshot): Record<string, unknown> | null {
    const data = snapshot.data();
    if (!(snapshot.exists && data) || data.deletedAt != null) {
        return null;
    }
    return data;
}

/** `lastSeenAt` moves at most once per interval, so an idle poll costs no write. */
function touchInTransaction(
    transaction: Transaction,
    runnerRef: DocumentReference,
    touch: { stored: RunnerRecord; now: Date; extra?: Record<string, unknown> }
): void {
    const { stored, now } = touch;
    const seenIsStale =
        now.getTime() - Date.parse(stored.lastSeenAt) >=
        RUNNER_SEEN_WRITE_INTERVAL_MS;
    const patch = {
        ...touch.extra,
        ...(seenIsStale ? { lastSeenAt: now } : {}),
    };
    if (Object.keys(patch).length > 0) {
        transaction.update(runnerRef, { ...patch, updatedAt: now });
    }
}

/**
 * Written when this poll brings a slot the queue could not use before: a run ended, or the
 * runner came back. A runner that still cannot work brings none, and polling it costs no write.
 */
function slotOpenedPatch(
    stored: RunnerRecord,
    report: RunnerClaimInput,
    active: string[],
    now: Date
): { slotFreedAt?: Date } {
    const cameBack = !(
        isRunnerAvailable(stored, now) ||
        runnerHealthBlocksWork(report.health, now)
    );
    const opened =
        active.length < stored.currentRunIds.length ||
        report.slots > stored.slots ||
        cameBack;
    return opened ? { slotFreedAt: now } : {};
}

const LEGACY_REPORT: RunnerClaimInput = {
    version: null,
    kinds: [...LEGACY_RUNNER_KINDS],
    health: null,
    slots: RUNNER_DEFAULT_SLOTS,
    verifies: false,
    liveMessages: false,
};

// Both sides come out of the same schema, so the keys are in the same order.
const sameHealth = (left: RunnerHealth | null, right: RunnerHealth | null) =>
    JSON.stringify(left) === JSON.stringify(right);

const sameIds = (left: readonly string[], right: readonly string[]) =>
    left.length === right.length &&
    left.every((id, index) => right[index] === id);

const sameKinds = (left: readonly string[], right: readonly string[]) =>
    left.length === right.length && left.every((kind) => right.includes(kind));

/** The version, kinds, slots and health the runner reports are written only when they change, not on every poll. */
function reportPatch(
    stored: RunnerRecord,
    report: RunnerClaimInput
): Record<string, unknown> {
    return stored.version === report.version &&
        sameKinds(stored.kinds, report.kinds) &&
        sameHealth(stored.health, report.health) &&
        stored.slots === report.slots
        ? {}
        : {
              version: report.version,
              kinds: report.kinds,
              health: report.health,
              slots: report.slots,
          };
}

/** The runner behind a token whose secret matches, or why the claim is refused. */
function claimingRunner(
    snapshot: DocumentSnapshot,
    credential: ClaimCredential
): { data: Record<string, unknown> } | { refused: ClaimRefusal } {
    const data = snapshot.data();
    if (
        !(
            snapshot.exists &&
            data &&
            credential.matches(toRunnerTokenHash(data))
        )
    ) {
        return { refused: "RUNNER_TOKEN_INVALID" };
    }
    if (data.deletedAt != null) {
        return { refused: "RUNNER_REVOKED" };
    }
    return { data };
}

const writeHeartbeatSession = (
    transaction: Transaction,
    input: {
        sessionRef: DocumentReference | null;
        stored: DocumentSnapshot | null;
        events: RunSessionEvent[] | undefined;
        run: RunRecord;
        now: Date;
    }
): SessionWriteResult | null =>
    input.sessionRef && input.stored && input.events
        ? writeSessionInTransaction(transaction, input.sessionRef, {
              run: input.run,
              stored: input.stored,
              events: input.events,
              now: input.now,
          })
        : null;

const lastActionUpdate = (written: SessionWriteResult | null) =>
    written?.lastAction ? { lastAction: written.lastAction } : {};

/** A queued retry or usage wait of `runId` that no runner took and nothing tied yet. */
const awaitsSessionOf = (next: RunRecord, runId: string): boolean =>
    next.active &&
    next.runnerId === null &&
    (next.executor === null || next.executor === "local") &&
    next.previousRunId === runId &&
    next.continuation === null &&
    (next.trigger === "retry" || next.trigger === "usage_limit");

/** Another runner cannot reach the session, so the run starts over on it. */
function releasedSession(run: RunRecord, runnerId: string) {
    const abandoned =
        run.continuation !== null && run.continuation.runnerId !== runnerId
            ? run.continuation
            : null;
    const released =
        abandoned === null
            ? {}
            : {
                  continuation: null,
                  resumeFailure: "runner_unavailable" as const,
              };
    return {
        released,
        report:
            abandoned === null ? {} : { abandonedRunner: abandoned.runnerName },
    };
}

/** A run that already closed only drops the ids its session confirmed late. */
function writeHeartbeatRun(
    transaction: Transaction,
    ref: DocumentReference,
    input: {
        run: RunRecord;
        report: Pick<
            RunnerHeartbeatWrite,
            "turns" | "permissionDenials" | "verification"
        >;
        waiting: { pendingMessages: string[] } | null;
        written: ReturnType<typeof writeHeartbeatSession>;
        now: Date;
    }
): void {
    const { run, report, waiting, written, now } = input;
    if (run.active) {
        transaction.update(ref, {
            ...report,
            ...waiting,
            lastHeartbeatAt: now,
            updatedAt: now,
            ...lastActionUpdate(written),
        });
    } else if (waiting) {
        transaction.update(ref, { ...waiting, updatedAt: now });
    }
}

/**
 * Local runners and their claims. Claiming a run, finishing it and registering a runner are
 * transactions: two runners of the same person polling at once, or a finish sent twice,
 * cannot both win.
 */
class RunnerRepository extends BaseRepository<RunnerRecord> {
    constructor() {
        super(db, RUNNER_TABLE, runnerMapper);
    }

    private runRef(runId: string) {
        return this.db.collection(RUN_TABLE).doc(runId);
    }

    /** Local runs of one person that no runner has claimed yet. */
    private waitingRunsQuery(userId: string) {
        return this.db
            .collection(RUN_TABLE)
            .where("executor", "==", "local")
            .where("active", "==", true)
            .where("runnerId", "==", null)
            .where("triggeredBy.userId", "==", userId);
    }

    private toRun(snapshot: DocumentSnapshot): RunRecord | null {
        const data = liveRow(snapshot);
        return data ? runMapper.toDTO({ id: snapshot.id, ...data }) : null;
    }

    async listByUser(userId: string): Promise<RunnerRecord[]> {
        const snapshot = await this.db
            .collection(this.table)
            .where("userId", "==", userId)
            .get();
        return snapshot.docs
            .map((docSnap) => this.toDTO(docSnap.id, docSnap.data()))
            .filter((runner) => runner.deletedAt === null);
    }

    /** Revoked runners included, so the guard can tell a revoked token from a forged one. */
    async findWithToken(runnerId: string): Promise<RunnerWithToken | null> {
        if (!isUsableDocumentId(runnerId)) {
            return null;
        }
        const snapshot = await this.db
            .collection(this.table)
            .doc(runnerId)
            .get();
        const data = snapshot.data();
        if (!(snapshot.exists && data)) {
            return null;
        }
        return {
            runner: this.toDTO(snapshot.id, data),
            tokenHash: toRunnerTokenHash(data),
        };
    }

    async touch(runnerId: string, now: Date): Promise<void> {
        await this.db
            .collection(this.table)
            .doc(runnerId)
            .update({ lastSeenAt: now, updatedAt: now });
    }

    async createRegistration(input: {
        userId: string;
        codeHash: string;
        expiresAt: Date;
        now: Date;
    }): Promise<void> {
        await this.db
            .collection(RUNNER_REGISTRATION_TABLE)
            .doc(input.codeHash)
            .create({
                userId: input.userId,
                expiresAt: input.expiresAt,
                usedAt: null,
                runnerId: null,
                createdAt: input.now,
            });
    }

    /**
     * Spends a registration code and creates the runner in the same transaction, so a code
     * registers one runner at most. An unknown, expired or used code gets the same answer.
     */
    async registerWithCode(input: {
        codeHash: string;
        name: string;
        mint: (runnerId: string) => MintedRunnerToken;
        now: Date;
    }): Promise<RegisterResult> {
        if (!isUsableDocumentId(input.codeHash)) {
            return { ok: false };
        }
        const { now } = input;
        const registrationRef = this.db
            .collection(RUNNER_REGISTRATION_TABLE)
            .doc(input.codeHash);
        const runnerRef = this.db.collection(this.table).doc();
        return await this.db.runTransaction(
            async (transaction): Promise<RegisterResult> => {
                const snapshot = await transaction.get(registrationRef);
                const data = snapshot.data();
                if (!(snapshot.exists && data) || data.usedAt != null) {
                    return { ok: false };
                }
                const expiresAt = data.expiresAt as { toDate?: () => Date };
                const expiry =
                    typeof expiresAt?.toDate === "function"
                        ? expiresAt.toDate()
                        : new Date(String(data.expiresAt));
                if (!(expiry.getTime() > now.getTime())) {
                    return { ok: false };
                }
                const userId = String(data.userId ?? "");
                const minted = input.mint(runnerRef.id);
                const document = {
                    userId,
                    name: input.name,
                    tokenHash: minted.tokenHash,
                    tokenLast4: minted.tokenLast4,
                    lastSeenAt: now,
                    currentRunIds: [],
                    slotFreedAt: now,
                    createdAt: now,
                    updatedAt: now,
                    deletedAt: null,
                };
                transaction.set(runnerRef, document);
                transaction.update(registrationRef, {
                    usedAt: now,
                    runnerId: runnerRef.id,
                });
                return {
                    ok: true,
                    runner: this.toDTO(runnerRef.id, document),
                    token: minted.token,
                };
            }
        );
    }

    /** A runner of another person reads as missing, so ids do not leak across people. */
    async revokeOwned(
        runnerId: string,
        userId: string,
        now: Date
    ): Promise<boolean> {
        if (!isUsableDocumentId(runnerId)) {
            return false;
        }
        const ref = this.db.collection(this.table).doc(runnerId);
        return await this.db.runTransaction(async (transaction) => {
            const data = liveRow(await transaction.get(ref));
            if (data === null || data.userId !== userId) {
                return false;
            }
            transaction.update(ref, {
                deletedAt: now,
                currentRunIds: [],
                updatedAt: now,
            });
            return true;
        });
    }

    async findRunsByIds(runIds: string[]): Promise<Map<string, RunRecord>> {
        const usable = runIds.filter(isUsableDocumentId);
        if (usable.length === 0) {
            return new Map();
        }
        const snapshots = await this.db.getAll(
            ...usable.map((runId) => this.runRef(runId))
        );
        const runs = new Map<string, RunRecord>();
        for (const snapshot of snapshots) {
            const run = this.toRun(snapshot);
            if (run !== null) {
                runs.set(run.id, run);
            }
        }
        return runs;
    }

    /**
     * Gives this runner the first local run in its owner's queue order, with a fresh agent token
     * that expires with the run's deadline. The token is checked on the
     * runner read inside the transaction, so a poll reads the runner once.
     */
    async claimNext(
        credential: ClaimCredential,
        mint: (runId: string) => MintedToken,
        now: Date,
        report: RunnerClaimInput = LEGACY_REPORT
    ): Promise<ClaimResult> {
        if (!isUsableDocumentId(credential.runnerId)) {
            return { refused: "RUNNER_TOKEN_INVALID" };
        }
        const runnerRef = this.db
            .collection(this.table)
            .doc(credential.runnerId);
        return await this.db.runTransaction(
            async (transaction): Promise<ClaimResult> => {
                const claiming = claimingRunner(
                    await transaction.get(runnerRef),
                    credential
                );
                if ("refused" in claiming) {
                    return claiming;
                }
                const stored = this.toDTO(credential.runnerId, claiming.data);
                const active = await this.activeRunIds(transaction, stored);
                const reported = {
                    ...reportPatch(stored, report),
                    ...(sameIds(active, stored.currentRunIds) &&
                    Array.isArray(claiming.data.currentRunIds)
                        ? {}
                        : { currentRunIds: active }),
                    ...slotOpenedPatch(stored, report, active, now),
                };
                if (
                    active.length >= report.slots ||
                    runnerHealthBlocksWork(report.health, now)
                ) {
                    touchInTransaction(transaction, runnerRef, {
                        stored,
                        now,
                        extra: reported,
                    });
                    return { run: null, userId: stored.userId };
                }
                const candidates = await transaction.get(
                    this.waitingRunsQuery(stored.userId)
                );
                const claimable = candidates.docs.map((docSnap) =>
                    runMapper.toDTO({ id: docSnap.id, ...docSnap.data() })
                );
                const hold = activeUsageHold(stored, now);
                if (hold !== null) {
                    await this.deferForHold(transaction, claimable, hold, now);
                    touchInTransaction(transaction, runnerRef, {
                        stored,
                        now,
                        extra: reported,
                    });
                    return { run: null, userId: stored.userId };
                }
                const run = pickClaimable(
                    claimable,
                    { ...stored, kinds: report.kinds },
                    now
                );
                if (run === null || run.deadlineAt === null) {
                    touchInTransaction(transaction, runnerRef, {
                        stored,
                        now,
                        extra: reported,
                    });
                    return { run: null, userId: stored.userId };
                }
                const cardRef = await this.cardOfRun(transaction, run);
                const { released, report: resumeReport } = releasedSession(
                    run,
                    stored.id
                );
                const { token, tokenHash } = mint(run.id);
                const deadlineAt = claimDeadline(
                    { ...run, deadlineAt: run.deadlineAt },
                    now
                );
                transaction.update(this.runRef(run.id), {
                    runnerId: stored.id,
                    runnerName: stored.name,
                    claimedAt: now,
                    tokenHash,
                    tokenExpiresAt: deadlineAt,
                    deadlineAt,
                    ...released,
                    acceptsMessages: report.liveMessages,
                    updatedAt: now,
                });
                transaction.update(runnerRef, {
                    ...reported,
                    currentRunIds: [...active, run.id],
                    lastSeenAt: now,
                    updatedAt: now,
                });
                if (cardRef !== null) {
                    this.markCardRunning(transaction, cardRef, {
                        run,
                        runnerName: stored.name,
                        acceptsMessages: report.liveMessages,
                        now,
                    });
                }
                return {
                    run: {
                        ...run,
                        ...released,
                        runnerId: stored.id,
                        runnerName: stored.name,
                        claimedAt: now.toISOString(),
                        deadlineAt: deadlineAt.toISOString(),
                    },
                    token,
                    ...resumeReport,
                };
            }
        );
    }

    async recordVerifyGate(
        runId: string,
        verifyGate: StageVerifyGate,
        now: Date
    ): Promise<void> {
        await this.runRef(runId).update({ verifyGate, updatedAt: now });
    }

    /**
     * What waits for a runner, in claim order, and what a column's WIP limit still holds back (not
     * yet released to any executor, so it has no position).
     */
    async listQueue(
        userId: string
    ): Promise<{ waiting: RunRecord[]; held: RunRecord[] }> {
        const snapshot = await this.db
            .collection(RUN_TABLE)
            .where("active", "==", true)
            .where("triggeredBy.userId", "==", userId)
            .get();
        const runs = snapshot.docs.map((docSnap) =>
            runMapper.toDTO({ id: docSnap.id, ...docSnap.data() })
        );
        return {
            waiting: runs
                .filter(
                    (run) =>
                        run.status === "running" &&
                        run.executor === "local" &&
                        run.runnerId === null
                )
                .sort(compareRunnerQueue),
            held: runs
                .filter(
                    (run) =>
                        run.status === "queued" &&
                        run.requestedExecutor !== "cloud"
                )
                .sort((left, right) =>
                    left.queuedAt.localeCompare(right.queuedAt)
                ),
        };
    }

    /**
     * Saves a new order for the runs waiting for a runner. `runIds` must be exactly the set that
     * waits now; a run that was claimed, released or belongs to someone else makes it `"stale"`.
     */
    async reorderQueue(
        userId: string,
        runIds: string[],
        now: Date
    ): Promise<"stale" | "ok"> {
        return await this.db.runTransaction(async (transaction) => {
            const waiting = (
                await transaction.get(this.waitingRunsQuery(userId))
            ).docs
                .map((docSnap) =>
                    runMapper.toDTO({ id: docSnap.id, ...docSnap.data() })
                )
                .filter((run) => run.status === "running");
            const current = new Set(waiting.map((run) => run.id));
            if (
                current.size !== runIds.length ||
                !runIds.every((id) => current.has(id))
            ) {
                return "stale";
            }
            const ranks = rerankRunnerQueue(
                waiting.map((run) => ({
                    id: run.id,
                    key: runnerQueueKey(run),
                })),
                runIds
            );
            for (const [id, queueRank] of ranks) {
                transaction.update(this.runRef(id), {
                    queueRank,
                    updatedAt: now,
                });
            }
            return "ok";
        });
    }

    /** Runs waiting for a runner start only after the hold; their cards say why. */
    private async deferForHold(
        transaction: Transaction,
        runs: RunRecord[],
        hold: Date,
        now: Date
    ): Promise<void> {
        const deferred = runs.flatMap((run) => {
            const shift = deferForUsageHold(run, hold);
            return shift === null ? [] : [{ run, shift }];
        });
        const cardRefs = await Promise.all(
            deferred.map(({ run }) => this.cardOfRun(transaction, run))
        );
        deferred.forEach(({ run, shift }, index) => {
            transaction.update(this.runRef(run.id), {
                notBefore: shift.notBefore,
                deadlineAt: shift.deadlineAt,
                updatedAt: now,
            });
            const cardRef = cardRefs[index];
            if (cardRef === null || cardRef === undefined) {
                return;
            }
            transaction.update(cardRef, {
                activeRun: activeRunDocument({
                    id: run.id,
                    phase: "waiting_runner",
                    runnerName: null,
                    claimedAt: null,
                    startedAt: run.startedAt,
                    notBefore: shift.notBefore.toISOString(),
                    waitsForUsageLimit: true,
                    ...continuesOnOf(run.continuation),
                }),
                updatedAt: now,
            });
            bumpBoardInTransaction(transaction, this.db, run.boardId, { now });
        });
    }

    /** Every runner of the person waits for the subscription to come back; a later hold wins. */
    async holdForUsage(userId: string, until: Date, now: Date): Promise<void> {
        const runners = await this.listByUser(userId);
        await Promise.all(
            runners
                .filter(
                    (runner) =>
                        runner.usageLimitedUntil === null ||
                        Date.parse(runner.usageLimitedUntil) < until.getTime()
                )
                .map((runner) =>
                    this.db
                        .collection(this.table)
                        .doc(runner.id)
                        .update({ usageLimitedUntil: until, updatedAt: now })
                )
        );
    }

    async clearUsageHold(userId: string, now: Date): Promise<void> {
        const runners = await this.listByUser(userId);
        await Promise.all(
            runners
                .filter((runner) => runner.usageLimitedUntil !== null)
                .map((runner) =>
                    this.db
                        .collection(this.table)
                        .doc(runner.id)
                        .update({ usageLimitedUntil: null, updatedAt: now })
                )
        );
    }

    /**
     * Records what a kept worktree is for. A turn limit offers the card a continuation; the usage
     * limit and the deadline link the run already queued, when nobody took it yet. It reads before
     * it writes, as the transaction requires.
     */
    private async keepWorktree(
        transaction: Transaction,
        input: {
            run: RunRecord;
            runnerName: string;
            write: RunnerFinishWrite;
            now: Date;
        }
    ): Promise<{ worktreeId: string | null; resume: KeptResume | null }> {
        const { run, write, now } = input;
        const { sessionId } = write;
        const cut =
            run.endReason === "turn_limit" ||
            run.endReason === "usage_limited" ||
            run.endReason === "timeout" ||
            (run.endReason === null && write.exit === "deadline");
        if (
            !(write.worktreeKept && cut) ||
            sessionId === null ||
            run.kind !== "card" ||
            !isUsableDocumentId(run.cardId)
        ) {
            return {
                worktreeId: null,
                resume: write.worktreeKept ? "kept" : null,
            };
        }
        // A run that started over works in a folder of its own.
        const worktreeId =
            write.resumeFailed === undefined
                ? (run.continuation?.worktreeId ?? run.id)
                : run.id;
        const cardRef = this.db.collection(CARD_TABLE).doc(run.cardId);
        const card = liveRow(await transaction.get(cardRef));
        if (run.endReason === "turn_limit") {
            const lastRun = card?.lastRun as { id?: unknown } | undefined;
            if (lastRun?.id === run.id) {
                transaction.update(cardRef, {
                    "lastRun.continuation": {
                        runnerName: run.runnerName ?? input.runnerName,
                        ownerLogin: run.triggeredBy.login,
                        keptAt: now.toISOString(),
                        continuations: run.continuation?.number ?? 0,
                    },
                    updatedAt: now,
                });
                bumpBoardInTransaction(transaction, this.db, run.boardId, {
                    now,
                });
            }
            return { worktreeId, resume: null };
        }
        const resume = await this.linkNextRun(transaction, {
            run: {
                ...run,
                runnerName: run.runnerName ?? input.runnerName,
                sessionId,
                worktreeId,
            },
            cardRef,
            nextId: card?.activeRunId,
            now,
        });
        return { worktreeId, resume };
    }

    /** Ties the run queued behind `run` to its session, while no runner took it. */
    private async linkNextRun(
        transaction: Transaction,
        input: {
            run: RunRecord;
            cardRef: DocumentReference;
            nextId: unknown;
            now: Date;
        }
    ): Promise<KeptResume> {
        const { run, cardRef, nextId, now } = input;
        const { endReason } = run;
        if (
            endReason === null ||
            typeof nextId !== "string" ||
            !isUsableDocumentId(nextId)
        ) {
            return "kept";
        }
        const next = this.toRun(await transaction.get(this.runRef(nextId)));
        if (next === null || !awaitsSessionOf(next, run.id)) {
            return "kept";
        }
        const linked = automaticResume(run, {
            endReason,
            startsAt: next.notBefore === null ? now : new Date(next.notBefore),
            keptAt: now,
        });
        if (!linked.ok) {
            return linked.reason ?? "kept";
        }
        transaction.update(this.runRef(next.id), {
            continuation: linked.continuation,
            timeoutResumes: linked.timeoutResumes,
            updatedAt: now,
        });
        transaction.update(cardRef, {
            "activeRun.continuesOn": linked.continuation.runnerName,
            updatedAt: now,
        });
        bumpBoardInTransaction(transaction, this.db, run.boardId, { now });
        return "linked";
    }

    /** The card the run belongs to, while that run is still its active one; read before any write. */
    private async cardOfRun(
        transaction: Transaction,
        run: RunRecord
    ): Promise<DocumentReference | null> {
        if (run.kind !== "card" || !isUsableDocumentId(run.cardId)) {
            return null;
        }
        const ref = this.db.collection(CARD_TABLE).doc(run.cardId);
        const card = liveRow(await transaction.get(ref));
        return card?.activeRunId === run.id ? ref : null;
    }

    /** The card stops reading "waiting for a runner" in the same transaction that hands the run over. */
    private markCardRunning(
        transaction: Transaction,
        cardRef: DocumentReference,
        claim: {
            run: RunRecord;
            runnerName: string;
            acceptsMessages: boolean;
            now: Date;
        }
    ): void {
        const { run, now } = claim;
        const activeRun: CardActiveRun = {
            id: run.id,
            phase: "running",
            runnerName: claim.runnerName,
            claimedAt: now.toISOString(),
            startedAt: run.startedAt,
            notBefore: run.notBefore,
            acceptsMessages: claim.acceptsMessages,
        };
        transaction.update(cardRef, {
            activeRun: activeRunDocument(activeRun),
            updatedAt: now,
        });
        bumpBoardInTransaction(transaction, this.db, run.boardId, { now });
    }

    /** The runs this runner holds that are still live; it gets a new one only below its slots. */
    private async activeRunIds(
        transaction: Transaction,
        stored: RunnerRecord
    ): Promise<string[]> {
        const runs: (RunRecord | null)[] = [];
        for (const runId of stored.currentRunIds) {
            runs.push(this.toRun(await transaction.get(this.runRef(runId))));
        }
        return runs
            .filter((run): run is RunRecord => run?.active === true)
            .map((run) => run.id);
    }

    async recordTurns(
        runner: Pick<RunnerRecord, "id">,
        runId: string,
        write: RunnerHeartbeatWrite,
        now: Date
    ): Promise<RunnerHeartbeatCheck> {
        const { turns, session, permissionDenials, verification } = write;
        const denials =
            permissionDenials === undefined ? {} : { permissionDenials };
        const measured = verification === undefined ? {} : { verification };
        if (!isUsableDocumentId(runId)) {
            return { ok: false, code: "RUNNER_RUN_MISMATCH" };
        }
        const ref = this.runRef(runId);
        return await this.db.runTransaction(
            async (transaction): Promise<RunnerHeartbeatCheck> => {
                const run = this.toRun(await transaction.get(ref));
                if (run === null || run.runnerId !== runner.id) {
                    return { ok: false, code: "RUNNER_RUN_MISMATCH" };
                }
                // The agent closes the stage before its session ends, so the last events
                // arrive after the run went inactive; only the runner's finish shuts them out.
                const sessionRef =
                    session && run.runnerFinishedAt === null
                        ? runSessionRef(this.db, runId)
                        : null;
                const stored = sessionRef
                    ? await transaction.get(sessionRef)
                    : null;
                const confirmed = await readConfirmedDeliveries(
                    transaction,
                    this.db,
                    run,
                    write.delivered
                );
                const pendingMessages = run.pendingMessages.filter(
                    (id) => !confirmed.ids.includes(id)
                );
                const written = writeHeartbeatSession(transaction, {
                    sessionRef,
                    stored,
                    events: session?.events,
                    run,
                    now,
                });
                writeHeartbeatRun(transaction, ref, {
                    run,
                    report: { turns, ...denials, ...measured },
                    waiting:
                        confirmed.ids.length > 0 ? { pendingMessages } : null,
                    written,
                    now,
                });
                writeConfirmedDeliveries(transaction, this.db, {
                    run,
                    confirmed,
                    now,
                });
                return {
                    ok: true,
                    run: run.active
                        ? {
                              ...run,
                              pendingMessages,
                              turns,
                              ...denials,
                              ...measured,
                              lastHeartbeatAt: now.toISOString(),
                          }
                        : { ...run, turns, ...denials },
                    sessionSeq: written?.lastSeq ?? null,
                };
            }
        );
    }

    /**
     * Records the end of a run on the runner side and frees the runner. The first finish
     * wins; a repeated one reports `recorded: false` and writes nothing.
     */
    async finishRun(
        runner: Pick<RunnerRecord, "id" | "name">,
        runId: string,
        write: RunnerFinishWrite,
        now: Date
    ): Promise<RunnerFinishResult> {
        if (!isUsableDocumentId(runId)) {
            return { ok: false, code: "RUNNER_RUN_MISMATCH" };
        }
        const ref = this.runRef(runId);
        const runnerRef = this.db.collection(this.table).doc(runner.id);
        return await this.db.runTransaction(
            async (transaction): Promise<RunnerFinishResult> => {
                const run = this.toRun(await transaction.get(ref));
                if (run === null || run.runnerId !== runner.id) {
                    return { ok: false, code: "RUNNER_RUN_MISMATCH" };
                }
                const runnerData = (await transaction.get(runnerRef)).data();
                if (run.runnerFinishedAt !== null) {
                    return { ok: true, run, recorded: false };
                }
                const sessionRef = runSessionRef(this.db, runId);
                const stored = await transaction.get(sessionRef);
                const confirmed = await readConfirmedDeliveries(
                    transaction,
                    this.db,
                    run,
                    write.delivered
                );
                const { worktreeId, resume } = await this.keepWorktree(
                    transaction,
                    { run, runnerName: runner.name, write, now }
                );
                const resumeFailure = write.resumeFailed ?? run.resumeFailure;
                const denials =
                    write.permissionDenials === undefined
                        ? {}
                        : { permissionDenials: write.permissionDenials };
                transaction.update(ref, {
                    turns: write.turns,
                    ...denials,
                    sandboxed: write.sandboxed,
                    sessionId: write.sessionId,
                    worktreeId,
                    resumeFailure,
                    runnerFinishedAt: now,
                    ...(confirmed.ids.length > 0
                        ? {
                              pendingMessages: run.pendingMessages.filter(
                                  (id) => !confirmed.ids.includes(id)
                              ),
                          }
                        : {}),
                    updatedAt: now,
                });
                writeConfirmedDeliveries(transaction, this.db, {
                    run,
                    confirmed,
                    now,
                });
                writeSessionInTransaction(transaction, sessionRef, {
                    run,
                    stored,
                    events: write.session?.events ?? [],
                    close: true,
                    now,
                });
                const held = runnerData
                    ? this.toDTO(runner.id, runnerData).currentRunIds
                    : [];
                if (held.includes(runId)) {
                    transaction.update(runnerRef, {
                        currentRunIds: held.filter((id) => id !== runId),
                        slotFreedAt: now,
                        updatedAt: now,
                    });
                }
                return {
                    ok: true,
                    run: {
                        ...run,
                        turns: write.turns,
                        ...denials,
                        sandboxed: write.sandboxed,
                        sessionId: write.sessionId,
                        runnerFinishedAt: now.toISOString(),
                        resumeFailure,
                    },
                    recorded: true,
                    resume,
                };
            }
        );
    }
}

export const runnerRepository = new RunnerRepository();
