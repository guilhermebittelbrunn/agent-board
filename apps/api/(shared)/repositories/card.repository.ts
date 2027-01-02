import {
    type CardDiscard,
    type CardDiscardRefusal,
    type CardPullRequest,
    type CardReopenRefusal,
    type CardState,
    cardDiscardRefusal,
    cardReopenRefusal,
    type DeliveryRevert,
    deliveryRevertStatus,
    hasPendingSplit,
    isIntegratedInCycle,
    isOnACycleBranch,
    type ReopenPlacement,
    type RunPerson,
    type SplitDraftsRefusal,
    splitDiscardReason,
    splitDraftsRefusal,
} from "@repo/kanban-contract";
import type { BoardWaitingDTO } from "@repo/sdk/src/types";
import { normalizeFirestoreInstant } from "@repo/shared/utils";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { QuerySnapshot } from "firebase-admin/firestore";
import { isUsableDocumentId } from "@/(shared)/lib/pagination";
import db from "../infra/database";
import { isIndexMissingError } from "../infra/firestore-errors";
import {
    CARD_TABLE,
    type CardRecord,
    cardIdFor,
    cardMapper,
    deliveryRevertDocument,
    discardDocument,
    pullRequestDocument,
} from "../mappers/card.mapper";
import { BaseRepository } from "./base.repository";
import {
    bumpBoardInBatch,
    bumpBoardInTransaction,
    releaseQueueEntry,
} from "./board-revision";
import { readClaim, type UploadClaim } from "./pending-upload.repository";

/** One write of a backlog sync: a new card, or the fields that changed on an existing one. */
export type CardSyncWrite =
    | { kind: "create"; id: string; document: Record<string, unknown> }
    | { kind: "update"; id: string; patch: Record<string, unknown> }
    | {
          kind: "relocate";
          id: string;
          expectedLane: "tasks" | "done";
          patch: Record<string, unknown>;
      };

export type CardMovePatch = {
    lane: "tasks" | "done";
    /** Only when the card goes back to Tasks, where it takes the end of the queue. */
    order?: number;
    /** `null` when the board moved the card itself (a merged or closed pull request). */
    movedByUserId: string | null;
};

/** What a pull request update writes; `null` from the updater leaves the card untouched. */
export type CardPullRequestPatch = {
    pullRequest?: CardPullRequest | null;
    pullRequestError?: { code: string; at: Date } | null;
    deliveryRevert?: DeliveryRevert | null;
    /** The check that the screen shows as "checked at"; moves the board revision with the rest. */
    pullRequestSyncedAt?: Date;
    /** Only the board's own hand-offs on the pull request stage: escalating or releasing the card. */
    state?: Extract<CardState, "waiting_input" | "idle">;
};

export type CardPullRequestMatch = {
    card: CardRecord;
    target: "delivery" | "revert";
};

export type CardMoveResult =
    | { ok: true; card: CardRecord }
    | {
          ok: false;
          code:
              | "CARD_NOT_FOUND"
              | "CARD_RUN_ACTIVE"
              | "CARD_DRAFT_NOT_APPROVED"
              | "CARD_INTEGRATED_IN_CYCLE";
      };

export type CardDiscardResult =
    | { ok: true; card: CardRecord }
    | { ok: false; code: "CARD_NOT_FOUND" | CardDiscardRefusal };

export type CardReopenResult =
    | { ok: true; card: CardRecord }
    | { ok: false; code: "CARD_NOT_FOUND" | CardReopenRefusal };

/** Why a draft write was refused when the transaction read the card again. */
export type DraftWriteRefusal =
    | "CARD_NOT_FOUND"
    | "CARD_NOT_DRAFT"
    | "CARD_RUN_ACTIVE"
    | "CARD_SPEC_NOT_READY";

export type SplitDraftWrite = {
    id: string;
    /** The slug the agent suggested, which the other parts point to. */
    partSlug: string;
    slug: string;
    document: Record<string, unknown>;
};

/** `code: null`: one of the new ids is already taken, so the caller has to pick other slugs. */
export type SplitDraftResult =
    | { ok: true }
    | { ok: false; code: "CARD_NOT_FOUND" | SplitDraftsRefusal | null };

export type BacklogApprovalDecision =
    | { ok: true; patch: Record<string, unknown> }
    | { ok: false; code: string; status: number };

export type BacklogApprovalResult =
    | { ok: true; card: CardRecord }
    | { ok: false; code: string; status: number };

/** `patch: null` accepts the request without writing. */
export type StartOnReleaseDecision =
    | { ok: true; patch: Record<string, unknown> | null }
    | { ok: false; code: string; status: number };

export type StartOnReleaseResult =
    | { ok: true; card: CardRecord }
    | { ok: false; code: string; status: number };

const isLiveRun = (value: unknown): boolean =>
    typeof value === "string" && value.length > 0;

/** The card is still where the sync read it: same lane, idle, outside a cycle and, in Done, put there by the sync. */
const canRelocate = (
    data: Record<string, unknown> | undefined,
    expectedLane: "tasks" | "done"
): boolean =>
    data !== undefined &&
    data.deletedAt == null &&
    data.lane === expectedLane &&
    !isLiveRun(data.activeRunId) &&
    data.cycleId == null &&
    !isOnACycleBranch(data as Pick<CardRecord, "cycleWork">) &&
    (expectedLane === "tasks" || data.doneBySync === true);

/** Firestore refuses a batch with more than 500 writes; one slot goes to the board revision. */
const BATCH_SIZE = 499;

const toMillis = (value: unknown): number =>
    new Date(normalizeFirestoreInstant(value)).getTime();

const boardIdOf = (data: Record<string, unknown>): string =>
    String(data.boardId ?? "");

/** `null` when the query cannot run because its composite index is not deployed. */
export type CardChanges = { live: CardRecord[]; removedSlugs: string[] } | null;

function pullRequestPatchFields(
    patch: CardPullRequestPatch
): Record<string, unknown> {
    return {
        ...(patch.pullRequest === undefined
            ? {}
            : {
                  pullRequest:
                      patch.pullRequest === null
                          ? null
                          : pullRequestDocument(patch.pullRequest),
              }),
        ...(patch.pullRequestError === undefined
            ? {}
            : { pullRequestError: patch.pullRequestError }),
        ...(patch.deliveryRevert === undefined
            ? {}
            : {
                  deliveryRevert:
                      patch.deliveryRevert === null
                          ? null
                          : deliveryRevertDocument(patch.deliveryRevert),
              }),
        ...(patch.pullRequestSyncedAt === undefined
            ? {}
            : { pullRequestSyncedAt: patch.pullRequestSyncedAt }),
        ...(patch.state === undefined ? {} : { state: patch.state }),
    };
}

export type BoardWaitingCounts = Omit<BoardWaitingDTO, "boardId">;

export type CreateDraftResult =
    | { ok: true; card: CardRecord }
    | { ok: false; reason: "taken" | "attachments" };

class CardRepository extends BaseRepository<CardRecord> {
    constructor() {
        super(db, CARD_TABLE, cardMapper);
    }

    /** Equalities only, so the single-field indexes serve every count without a composite index. */
    async countWaiting(
        boardId: string,
        pullRequestStageKey: string | null
    ): Promise<BoardWaitingCounts> {
        const live = this.db
            .collection(this.table)
            .where("boardId", "==", boardId)
            .where("deletedAt", "==", null);
        const [waitingInput, failed, awaitingPullRequest] = await Promise.all([
            this.countQuery(live.where("state", "==", "waiting_input")),
            this.countQuery(live.where("state", "==", "failed")),
            pullRequestStageKey === null
                ? 0
                : this.countQuery(
                      live
                          .where("lane", "==", "stage")
                          .where("stageKey", "==", pullRequestStageKey)
                          .where("state", "==", "idle")
                  ),
        ]);
        return { waitingInput, failed, awaitingPullRequest };
    }

    /** A board holds tens of specs, and the board screen needs all of them at once. */
    async listByBoard(boardId: string): Promise<CardRecord[]> {
        const snapshot = await this.db
            .collection(this.table)
            .where("boardId", "==", boardId)
            .where("deletedAt", "==", null)
            .get();
        return snapshot.docs.map((docSnap) =>
            this.toDTO(docSnap.id, docSnap.data() as Record<string, unknown>)
        );
    }

    /** Two equalities, served without a composite index; deleted cards and other lanes are filtered here. */
    async listByStage(
        boardId: string,
        stageKey: string
    ): Promise<CardRecord[]> {
        const snapshot = await this.db
            .collection(this.table)
            .where("boardId", "==", boardId)
            .where("stageKey", "==", stageKey)
            .get();
        return snapshot.docs
            .map((docSnap) =>
                this.toDTO(
                    docSnap.id,
                    docSnap.data() as Record<string, unknown>
                )
            )
            .filter((card) => card.deletedAt === null && card.lane === "stage");
    }

    /**
     * Writes the check instant only if the last one is older than `floorMs`. It touches neither
     * `updatedAt` nor the board revision: the screen never shows this field.
     */
    async claimPullRequestSync(
        id: string,
        now: Date,
        floorMs: number
    ): Promise<boolean> {
        if (!isUsableDocumentId(id)) {
            return false;
        }
        const ref = this.db.collection(this.table).doc(id);
        return await this.db.runTransaction(async (transaction) => {
            const snapshot = await transaction.get(ref);
            const data = snapshot.data();
            if (!(snapshot.exists && data) || data.deletedAt != null) {
                return false;
            }
            const last = data.pullRequestCheckedAt;
            if (last != null && now.getTime() - toMillis(last) < floorMs) {
                return false;
            }
            transaction.update(ref, { pullRequestCheckedAt: now });
            return true;
        });
    }

    /** One batch; neither `updatedAt` nor the board revision moves. */
    async markPullRequestChecked(ids: string[], now: Date): Promise<void> {
        const usable = ids.filter(isUsableDocumentId);
        for (let start = 0; start < usable.length; start += BATCH_SIZE) {
            const batch = this.db.batch();
            for (const id of usable.slice(start, start + BATCH_SIZE)) {
                batch.update(this.db.collection(this.table).doc(id), {
                    pullRequestCheckedAt: now,
                });
            }
            await batch.commit();
        }
    }

    /**
     * The cards written since `since`, the deleted ones included so the screen can drop them.
     * Needs the composite index on (`boardId`, `updatedAt`); without it the caller falls back
     * to the whole list.
     */
    async listChangedSince(boardId: string, since: Date): Promise<CardChanges> {
        let snapshot: QuerySnapshot;
        try {
            snapshot = await this.db
                .collection(this.table)
                .where("boardId", "==", boardId)
                .where("updatedAt", ">", since)
                .get();
        } catch (error) {
            if (isIndexMissingError(error)) {
                return null;
            }
            throw error;
        }
        const live: CardRecord[] = [];
        const removedSlugs: string[] = [];
        for (const docSnap of snapshot.docs) {
            const card = this.toDTO(
                docSnap.id,
                docSnap.data() as Record<string, unknown>
            );
            if (card.deletedAt === null) {
                live.push(card);
            } else {
                removedSlugs.push(card.slug);
            }
        }
        return { live, removedSlugs };
    }

    /** Cards in Done moved since `since`, newest first, up to `limit`; needs the composite index on `boardId`, `lane` and `movedAt`. Deleted ones are for the caller to drop. */
    async listDoneSince(
        boardId: string,
        since: Date,
        limit: number
    ): Promise<CardRecord[]> {
        const snapshot = await this.db
            .collection(this.table)
            .where("boardId", "==", boardId)
            .where("lane", "==", "done")
            .where("movedAt", ">=", since)
            .orderBy("movedAt", "desc")
            .limit(limit)
            .get();
        return snapshot.docs.map((docSnap) =>
            this.toDTO(docSnap.id, docSnap.data() as Record<string, unknown>)
        );
    }

    /** Cards in `lane` that left the flow at or before `cutoff`; reuses the composite index on `boardId`, `lane` and `movedAt` descending. Deleted ones are for the caller to drop. */
    async listLeftFlowBefore(
        boardId: string,
        lane: "done" | "discarded",
        cutoff: Date
    ): Promise<CardRecord[]> {
        const snapshot = await this.db
            .collection(this.table)
            .where("boardId", "==", boardId)
            .where("lane", "==", lane)
            .where("movedAt", "<=", cutoff)
            .orderBy("movedAt", "desc")
            .get();
        return snapshot.docs.map((docSnap) =>
            this.toDTO(docSnap.id, docSnap.data() as Record<string, unknown>)
        );
    }

    /** Drops the cover only while it still points at `eventId`; a newer picture keeps its place. */
    async clearCover(id: string, eventId: string, now: Date): Promise<void> {
        const ref = this.db.collection(this.table).doc(id);
        await this.db.runTransaction(async (transaction) => {
            const data = (await transaction.get(ref)).data();
            if (data?.coverImage?.eventId !== eventId) {
                return;
            }
            transaction.update(ref, { coverImage: null, updatedAt: now });
            bumpBoardInTransaction(transaction, this.db, boardIdOf(data), {
                now,
            });
        });
    }

    async findBySlug(
        boardId: string,
        slug: string
    ): Promise<CardRecord | null> {
        const id = cardIdFor(boardId, slug);
        if (!isUsableDocumentId(id)) {
            return null;
        }
        const card = await this.findById(id);
        return card?.boardId === boardId ? card : null;
    }

    /** The delivery pull request wins over a revert one with the same number. */
    async findByPullRequest(
        boardId: string,
        number: number
    ): Promise<CardPullRequestMatch | null> {
        const cards = await this.listByBoard(boardId);
        const delivery = cards.find(
            (card) => card.pullRequest?.number === number
        );
        if (delivery) {
            return { card: delivery, target: "delivery" };
        }
        const revert = cards.find(
            (card) => card.deliveryRevert?.pullRequest?.number === number
        );
        return revert ? { card: revert, target: "revert" } : null;
    }

    /** Two equalities, served without a composite index. */
    async listOpenReverts(boardId: string): Promise<CardRecord[]> {
        const snapshot = await this.db
            .collection(this.table)
            .where("boardId", "==", boardId)
            .where("deliveryRevert.pullRequest.state", "==", "open")
            .get();
        return snapshot.docs
            .map((docSnap) =>
                this.toDTO(
                    docSnap.id,
                    docSnap.data() as Record<string, unknown>
                )
            )
            .filter(
                (card) =>
                    card.deletedAt === null &&
                    deliveryRevertStatus(card) === "open"
            );
    }

    /**
     * Reads the card and writes what `update` decides in one transaction, so two webhook
     * deliveries for the same pull request cannot overwrite each other's change.
     */
    async updatePullRequest(
        id: string,
        update: (card: CardRecord) => CardPullRequestPatch | null
    ): Promise<CardRecord | null> {
        if (!isUsableDocumentId(id)) {
            return null;
        }
        const ref = this.db.collection(this.table).doc(id);
        const written = await this.db.runTransaction(async (transaction) => {
            const snapshot = await transaction.get(ref);
            const data = snapshot.data();
            if (!(snapshot.exists && data) || data.deletedAt != null) {
                return false;
            }
            const current = this.toDTO(snapshot.id, data);
            const patch = update(current);
            if (patch === null) {
                return true;
            }
            transaction.update(ref, {
                ...pullRequestPatchFields(patch),
                updatedAt: new Date(),
            });
            const delivered =
                current.pullRequest?.state !== "merged" &&
                patch.pullRequest?.state === "merged";
            bumpBoardInTransaction(transaction, this.db, boardIdOf(data), {
                now: new Date(),
                ...(delivered
                    ? { extra: releaseQueueEntry(current.slug) }
                    : {}),
            });
            return true;
        });
        return written ? this.findById(id) : null;
    }

    /**
     * Creates and updates go in batches. A relocation changes the lane, so it rereads the card
     * in a transaction and is skipped when the card was triggered, moved or put in a cycle
     * since the sync read it; the next sync decides again.
     */
    async applySync(boardId: string, writes: CardSyncWrite[]): Promise<void> {
        const batched = writes.filter((write) => write.kind !== "relocate");
        for (let start = 0; start < batched.length; start += BATCH_SIZE) {
            const batch = this.db.batch();
            bumpBoardInBatch(batch, this.db, boardId, new Date());
            for (const write of batched.slice(start, start + BATCH_SIZE)) {
                const ref = this.db.collection(this.table).doc(write.id);
                if (write.kind === "create") {
                    batch.set(ref, write.document);
                } else if (write.kind === "update") {
                    batch.update(ref, write.patch);
                }
            }
            await batch.commit();
        }
        for (const write of writes) {
            if (write.kind !== "relocate") {
                continue;
            }
            const ref = this.db.collection(this.table).doc(write.id);
            await this.db.runTransaction(async (transaction) => {
                const data = (await transaction.get(ref)).data();
                if (canRelocate(data, write.expectedLane)) {
                    transaction.update(ref, write.patch);
                    bumpBoardInTransaction(transaction, this.db, boardId, {
                        now: new Date(),
                    });
                }
            });
        }
    }

    /** Writes `order = position` for each slug, in one batch per 500 cards. */
    async reorder(boardId: string, slugs: string[]): Promise<void> {
        const at = new Date();
        for (let start = 0; start < slugs.length; start += BATCH_SIZE) {
            const batch = this.db.batch();
            bumpBoardInBatch(batch, this.db, boardId, at);
            slugs.slice(start, start + BATCH_SIZE).forEach((slug, offset) => {
                batch.update(
                    this.db
                        .collection(this.table)
                        .doc(cardIdFor(boardId, slug)),
                    { order: start + offset, updatedAt: at }
                );
            });
            await batch.commit();
        }
    }

    /**
     * Takes the card out of the stage columns. The live run is checked again inside the
     * transaction, so a trigger landing between the read and the write cannot leave a
     * running card in Tasks.
     */
    async move(id: string, patch: CardMovePatch): Promise<CardMoveResult> {
        const ref = this.db.collection(this.table).doc(id);
        const at = new Date();
        const outcome = await this.db.runTransaction(async (transaction) => {
            const snapshot = await transaction.get(ref);
            const data = snapshot.data();
            if (!(snapshot.exists && data) || data.deletedAt != null) {
                return "CARD_NOT_FOUND" as const;
            }
            if (data.lane === "drafts") {
                return "CARD_DRAFT_NOT_APPROVED" as const;
            }
            if (isLiveRun(data.activeRunId)) {
                return "CARD_RUN_ACTIVE" as const;
            }
            // The card may have been integrated after the caller read it.
            if (
                patch.movedByUserId !== null &&
                isIntegratedInCycle(data as Pick<CardRecord, "cycleWork">)
            ) {
                return "CARD_INTEGRATED_IN_CYCLE" as const;
            }
            transaction.update(ref, {
                lane: patch.lane,
                stageKey: null,
                state: "idle",
                doneBySync: false,
                startOnRelease: null,
                ...(patch.order === undefined ? {} : { order: patch.order }),
                movedAt: at,
                movedByUserId: patch.movedByUserId,
                updatedAt: at,
            });
            bumpBoardInTransaction(transaction, this.db, boardIdOf(data), {
                now: at,
            });
            return null;
        });
        if (outcome !== null) {
            return { ok: false, code: outcome };
        }
        const card = await this.findById(id);
        return card
            ? { ok: true, card }
            : { ok: false, code: "CARD_NOT_FOUND" };
    }

    /**
     * Takes a card straight to Discarded. The refusal rules run again inside the transaction,
     * so a run or a pull request that arrived after the read still stops the discard.
     */
    async discard(
        id: string,
        input: { discard: CardDiscard; movedByUserId: string | null }
    ): Promise<CardDiscardResult> {
        const ref = this.db.collection(this.table).doc(id);
        const at = new Date();
        const refusal = await this.db.runTransaction(async (transaction) => {
            const snapshot = await transaction.get(ref);
            const data = snapshot.data();
            if (!(snapshot.exists && data) || data.deletedAt != null) {
                return "CARD_NOT_FOUND" as const;
            }
            const current = this.toDTO(snapshot.id, data);
            const refused = cardDiscardRefusal(current);
            if (refused !== null) {
                return refused;
            }
            transaction.update(ref, {
                lane: "discarded",
                stageKey: null,
                state: "idle",
                cycleId: null,
                pendingAsk: null,
                doneBySync: false,
                startOnRelease: null,
                discard: discardDocument({
                    ...input.discard,
                    pending: false,
                    recorded: null,
                }),
                movedAt: at,
                movedByUserId: input.movedByUserId,
                updatedAt: at,
            });
            bumpBoardInTransaction(transaction, this.db, boardIdOf(data), {
                now: at,
            });
            return null;
        });
        if (refusal !== null) {
            return { ok: false, code: refusal };
        }
        const card = await this.findById(id);
        return card
            ? { ok: true, card }
            : { ok: false, code: "CARD_NOT_FOUND" };
    }

    /** Takes a discarded or discarding card back to `placement`, idle and with its counters reset. */
    async reopen(
        id: string,
        input: {
            placement: (card: CardRecord) => ReopenPlacement;
            order: number;
            movedByUserId: string | null;
        }
    ): Promise<CardReopenResult> {
        const ref = this.db.collection(this.table).doc(id);
        const at = new Date();
        const refusal = await this.db.runTransaction(async (transaction) => {
            const snapshot = await transaction.get(ref);
            const data = snapshot.data();
            if (!(snapshot.exists && data) || data.deletedAt != null) {
                return "CARD_NOT_FOUND" as const;
            }
            const current = this.toDTO(snapshot.id, data);
            const refused = cardReopenRefusal(current);
            if (refused !== null) {
                return refused;
            }
            const placement = input.placement(current);
            transaction.update(ref, {
                lane: placement.lane,
                stageKey:
                    placement.lane === "stage" ? placement.stageKey : null,
                state: "idle",
                reworkLoops: 0,
                retries: 0,
                discard: null,
                lastRun: null,
                pendingAsk: null,
                startOnRelease: null,
                ...(placement.lane === "tasks" ? { order: input.order } : {}),
                movedAt: at,
                movedByUserId: input.movedByUserId,
                updatedAt: at,
            });
            bumpBoardInTransaction(transaction, this.db, boardIdOf(data), {
                now: at,
            });
            return null;
        });
        if (refusal !== null) {
            return { ok: false, code: refusal };
        }
        const card = await this.findById(id);
        return card
            ? { ok: true, card }
            : { ok: false, code: "CARD_NOT_FOUND" };
    }

    /** The record stage's pull request merged or closed: the card leaves for Discarded for good. */
    async finishDiscard(
        id: string,
        input: { recorded: boolean }
    ): Promise<void> {
        const ref = this.db.collection(this.table).doc(id);
        const at = new Date();
        await this.db.runTransaction(async (transaction) => {
            const data = (await transaction.get(ref)).data();
            if (data?.discard?.pending !== true) {
                return;
            }
            transaction.update(ref, {
                lane: "discarded",
                stageKey: null,
                state: "idle",
                cycleId: null,
                pendingAsk: null,
                doneBySync: false,
                "discard.pending": false,
                "discard.recorded": input.recorded,
                movedAt: at,
                updatedAt: at,
            });
            bumpBoardInTransaction(transaction, this.db, boardIdOf(data), {
                now: at,
            });
        });
    }

    /** Unlinks the cards still pointing at a cycle that ended; a card moved on is left alone. */
    /**
     * A task that left its cycle unintegrated no longer counts as being built on its branch. With
     * the branch gone there is nothing left to remember, and the card goes back to the base.
     */
    async leaveCycleWork(
        cardIds: string[],
        cycleId: string,
        branchGone = false
    ): Promise<void> {
        for (const id of cardIds.filter(isUsableDocumentId)) {
            const ref = this.db.collection(this.table).doc(id);
            await this.db.runTransaction(async (transaction) => {
                const data = (await transaction.get(ref)).data();
                const work = data?.cycleWork;
                if (
                    work?.cycleId === cycleId &&
                    (branchGone || work.state === "working")
                ) {
                    const at = new Date();
                    transaction.update(ref, {
                        ...(branchGone
                            ? { cycleWork: null }
                            : { "cycleWork.state": "left" }),
                        updatedAt: at,
                    });
                    bumpBoardInTransaction(
                        transaction,
                        this.db,
                        boardIdOf(data ?? {}),
                        { now: at }
                    );
                }
            });
        }
    }

    async detachCycle(cardIds: string[], cycleId: string): Promise<void> {
        for (const id of cardIds.filter(isUsableDocumentId)) {
            const ref = this.db.collection(this.table).doc(id);
            await this.db.runTransaction(async (transaction) => {
                const data = (await transaction.get(ref)).data();
                if (data?.cycleId === cycleId) {
                    const at = new Date();
                    transaction.update(ref, { cycleId: null, updatedAt: at });
                    bumpBoardInTransaction(
                        transaction,
                        this.db,
                        boardIdOf(data),
                        { now: at }
                    );
                }
            });
        }
    }

    /** A discarded draft keeps its document, so its id (and its branch) stay taken. */
    async isIdTaken(id: string): Promise<boolean> {
        if (!isUsableDocumentId(id)) {
            return true;
        }
        const snapshot = await this.db.collection(this.table).doc(id).get();
        return snapshot.exists;
    }

    /**
     * `taken` when another request created the same id first. The card and the end of its
     * files' pending state are written together, so the cleanup never takes a linked file.
     */
    async createDraft(
        id: string,
        document: Record<string, unknown>,
        claim: UploadClaim
    ): Promise<CreateDraftResult> {
        const ref = this.db.collection(this.table).doc(id);
        const refusal = await this.db.runTransaction(async (transaction) => {
            const snapshot = await transaction.get(ref);
            if (snapshot.exists) {
                return "taken" as const;
            }
            const claimed = await readClaim(transaction, this.db, claim);
            if (claimed === null) {
                return "attachments" as const;
            }
            transaction.create(ref, document);
            for (const upload of claimed) {
                transaction.delete(upload);
            }
            bumpBoardInTransaction(transaction, this.db, boardIdOf(document), {
                now: new Date(),
            });
            return null;
        });
        if (refusal !== null) {
            return { ok: false, reason: refusal };
        }
        const card = await this.findById(id);
        return card ? { ok: true, card } : { ok: false, reason: "taken" };
    }

    /** Drops the marker only while it still points at `eventId`; a newer comment keeps it. */
    async clearAttachmentMarker(id: string, eventId: string): Promise<void> {
        const ref = this.db.collection(this.table).doc(id);
        await this.db.runTransaction(async (transaction) => {
            const data = (await transaction.get(ref)).data();
            if (data?.attachmentEventId === eventId) {
                transaction.update(ref, { attachmentEventId: null });
            }
        });
    }

    /** Whether a card of the board, deleted ones included, asked by this person cites the file. */
    async citesRequestAttachment(
        boardId: string,
        requesterId: string,
        attachmentId: string
    ): Promise<boolean> {
        const snapshot = await this.db
            .collection(this.table)
            .where("boardId", "==", boardId)
            .where("request.requestedBy.userId", "==", requesterId)
            .get();
        return snapshot.docs.some((docSnap) =>
            this.toDTO(
                docSnap.id,
                docSnap.data() as Record<string, unknown>
            ).request?.attachments.some((item) => item.id === attachmentId)
        );
    }

    /**
     * Moves an approved draft to Tasks. A run, a question or a failed round that appeared
     * after the route read the card is checked again here, so nothing unfinished gets approved.
     */
    async approveDraft(
        id: string,
        patch: Record<string, unknown>
    ): Promise<
        { ok: true; card: CardRecord } | { ok: false; code: DraftWriteRefusal }
    > {
        const ref = this.db.collection(this.table).doc(id);
        const refusal = await this.db.runTransaction(async (transaction) => {
            const snapshot = await transaction.get(ref);
            const data = snapshot.data();
            if (!(snapshot.exists && data) || data.deletedAt != null) {
                return "CARD_NOT_FOUND" as const;
            }
            if (data.lane !== "drafts") {
                return "CARD_NOT_DRAFT" as const;
            }
            if (
                isLiveRun(data.activeRunId) ||
                data.pendingAsk != null ||
                data.state !== "idle" ||
                hasPendingSplit(this.toDTO(snapshot.id, data))
            ) {
                return "CARD_SPEC_NOT_READY" as const;
            }
            transaction.update(ref, patch);
            bumpBoardInTransaction(transaction, this.db, boardIdOf(data), {
                now: new Date(),
            });
            return null;
        });
        if (refusal !== null) {
            return { ok: false, code: refusal };
        }
        const card = await this.findById(id);
        return card
            ? { ok: true, card }
            : { ok: false, code: "CARD_NOT_FOUND" };
    }

    /** Approves a backlog card only if `decide`, run on the card read inside the transaction, still accepts it. */
    async approveBacklogSpec(
        id: string,
        decide: (card: CardRecord) => BacklogApprovalDecision
    ): Promise<BacklogApprovalResult> {
        const ref = this.db.collection(this.table).doc(id);
        const decision = await this.db.runTransaction(async (transaction) => {
            const snapshot = await transaction.get(ref);
            const data = snapshot.data();
            if (!(snapshot.exists && data) || data.deletedAt != null) {
                return {
                    ok: false,
                    code: "CARD_NOT_FOUND",
                    status: HTTP_STATUS.NOT_FOUND,
                } as const;
            }
            const result = decide(this.toDTO(snapshot.id, data));
            if (result.ok) {
                transaction.update(ref, result.patch);
                bumpBoardInTransaction(transaction, this.db, boardIdOf(data), {
                    now: new Date(),
                    ...(data.startOnRelease == null
                        ? {}
                        : { extra: releaseQueueEntry(String(data.slug)) }),
                });
            }
            return result;
        });
        if (!decision.ok) {
            return decision;
        }
        const card = await this.findById(id);
        return card
            ? { ok: true, card }
            : {
                  ok: false,
                  code: "CARD_NOT_FOUND",
                  status: HTTP_STATUS.NOT_FOUND,
              };
    }

    /** `decide` runs on the card read inside the transaction. */
    async setStartOnRelease(
        id: string,
        decide: (card: CardRecord) => StartOnReleaseDecision
    ): Promise<StartOnReleaseResult> {
        const ref = this.db.collection(this.table).doc(id);
        const notFound = {
            ok: false,
            code: "CARD_NOT_FOUND",
            status: HTTP_STATUS.NOT_FOUND,
        } as const;
        const decision = await this.db.runTransaction(async (transaction) => {
            const snapshot = await transaction.get(ref);
            const data = snapshot.data();
            if (!(snapshot.exists && data) || data.deletedAt != null) {
                return notFound;
            }
            const result = decide(this.toDTO(snapshot.id, data));
            if (result.ok && result.patch !== null) {
                const now = new Date();
                transaction.update(ref, { ...result.patch, updatedAt: now });
                bumpBoardInTransaction(transaction, this.db, boardIdOf(data), {
                    now,
                });
            }
            return result;
        });
        if (!decision.ok) {
            return decision;
        }
        const card = await this.findById(id);
        return card ? { ok: true, card } : notFound;
    }

    /** Clears the mark only while it is still the one set at `at`. */
    async clearStartOnRelease(id: string, at: string): Promise<void> {
        const ref = this.db.collection(this.table).doc(id);
        await this.db.runTransaction(async (transaction) => {
            const data = (await transaction.get(ref)).data();
            const stored = data?.startOnRelease;
            if (!(data && stored) || toMillis(stored.at) !== Date.parse(at)) {
                return;
            }
            const now = new Date();
            transaction.update(ref, { startOnRelease: null, updatedAt: now });
            bumpBoardInTransaction(transaction, this.db, boardIdOf(data), {
                now,
            });
        });
    }

    /**
     * Creates every chosen part and takes the split draft to Discarded in one transaction, so
     * either all the cards exist or none does.
     */
    async splitDraft(
        id: string,
        input: {
            runId: string;
            drafts: SplitDraftWrite[];
            by: RunPerson;
            now: Date;
        }
    ): Promise<SplitDraftResult> {
        const ref = this.db.collection(this.table).doc(id);
        const { now, by } = input;
        const refs = input.drafts.map((draft) =>
            this.db.collection(this.table).doc(draft.id)
        );
        return await this.db.runTransaction(
            async (transaction): Promise<SplitDraftResult> => {
                const snapshot = await transaction.get(ref);
                const taken = await transaction.getAll(...refs);
                const data = snapshot.data();
                if (!(snapshot.exists && data) || data.deletedAt != null) {
                    return { ok: false, code: "CARD_NOT_FOUND" };
                }
                const current = this.toDTO(snapshot.id, data);
                const refused = splitDraftsRefusal(current, input.runId);
                if (refused !== null) {
                    return { ok: false, code: refused };
                }
                if (taken.some((draft) => draft.exists)) {
                    return { ok: false, code: null };
                }
                for (const [index, draft] of input.drafts.entries()) {
                    transaction.create(refs[index], draft.document);
                }
                const slugs = new Map(
                    input.drafts.map((draft) => [draft.partSlug, draft.slug])
                );
                transaction.update(ref, {
                    lane: "discarded",
                    stageKey: null,
                    state: "idle",
                    cycleId: null,
                    pendingAsk: null,
                    doneBySync: false,
                    discard: discardDocument({
                        reason: splitDiscardReason(input.drafts.length),
                        stageKey: null,
                        by: { kind: "person", ...by },
                        at: now.toISOString(),
                        pending: false,
                        recorded: null,
                    }),
                    "split.parts": current.split?.parts.map((part) => ({
                        ...part,
                        status: slugs.has(part.slug) ? "created" : "dismissed",
                        draftSlug: slugs.get(part.slug) ?? null,
                    })),
                    "split.decidedAt": now,
                    "split.decidedBy": {
                        userId: by.userId,
                        login: by.login,
                    },
                    movedAt: now,
                    movedByUserId: by.userId,
                    updatedAt: now,
                });
                bumpBoardInTransaction(transaction, this.db, boardIdOf(data), {
                    now,
                });
                return { ok: true };
            }
        );
    }

    async discardDraft(
        id: string,
        at: Date
    ): Promise<DraftWriteRefusal | null> {
        const ref = this.db.collection(this.table).doc(id);
        return await this.db.runTransaction(async (transaction) => {
            const snapshot = await transaction.get(ref);
            const data = snapshot.data();
            if (!(snapshot.exists && data) || data.deletedAt != null) {
                return "CARD_NOT_FOUND" as const;
            }
            if (data.lane !== "drafts") {
                return "CARD_NOT_DRAFT" as const;
            }
            if (isLiveRun(data.activeRunId)) {
                return "CARD_RUN_ACTIVE" as const;
            }
            transaction.update(ref, { deletedAt: at, updatedAt: at });
            bumpBoardInTransaction(transaction, this.db, boardIdOf(data), {
                now: at,
            });
            return null;
        });
    }
}

export const cardRepository = new CardRepository();
