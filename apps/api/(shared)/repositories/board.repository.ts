import type {
    BoardFlowOverrides,
    CycleScheduleInput,
    CycleScheduleOutcome,
    RunPerson,
} from "@repo/kanban-contract";
import type {
    BoardBacklogSyncDTO,
    BoardColumnColorsDTO,
    BoardDiscoverySettingsDTO,
    BoardDTO,
    BoardStageSettingsDTO,
    CycleScheduleDTO,
    RepositoryBoardLink,
} from "@repo/sdk/src/types";
import { normalizeFirestoreInstant } from "@repo/shared/utils";
import { logEvent } from "@repo/shared/utils/helpers/log";
import { FieldValue, type Query } from "firebase-admin/firestore";
import { isUsableDocumentId } from "@/(shared)/lib/pagination";
import db from "../infra/database";
import { isAlreadyExistsError } from "../infra/firestore-errors";
import {
    type BoardBacklogSyncInput,
    type BoardRecordInput,
    type BoardSyncState,
    boardMapper,
    type CycleScheduleOwner,
    isReleaseDue,
    RELEASE_MAX_ATTEMPTS,
    toBoardSyncState,
    toCycleSchedule,
    toCycleScheduleOwner,
    toReleaseQueue,
} from "../mappers/board.mapper";
import {
    BOARD_MEMBER_TABLE,
    type MemberWrite,
} from "../mappers/board-member.mapper";
import { BaseRepository } from "./base.repository";
import { releaseQueueEntry } from "./board-revision";

export type BoardReloadPatch = Pick<
    BoardRecordInput,
    "name" | "repository" | "config" | "configSource"
>;

export type ScheduleRunResult = {
    outcome: CycleScheduleOutcome;
    code?: string | null;
    cycleId?: string | null;
};

export type ClaimedCycleSchedule = {
    schedule: CycleScheduleDTO;
    owner: CycleScheduleOwner;
};

/** Long enough for one backlog read and its triggers; a dead process frees the queue after it. */
const RELEASE_LEASE_MS = 120_000;

export type ReleaseClaim = {
    board: BoardDTO;
    slugs: string[];
    attempt: number;
};

const asRecord = (value: unknown): Record<string, unknown> =>
    value !== null && typeof value === "object"
        ? (value as Record<string, unknown>)
        : {};

const slotMs = (value: unknown): number | null =>
    value == null ? null : Date.parse(normalizeFirestoreInstant(value));

class BoardRepository extends BaseRepository<BoardDTO> {
    constructor() {
        super(db, "board", boardMapper);
    }

    private ownedBy(userId: string): Query {
        return this.db
            .collection(this.table)
            .where("ownerUserId", "==", userId);
    }

    /** The board and its counters, in the single read the guard pays for. */
    async findWithSync(
        id: string
    ): Promise<{ board: BoardDTO; sync: BoardSyncState } | null> {
        if (!isUsableDocumentId(id)) {
            return null;
        }
        const snapshot = await this.db.collection(this.table).doc(id).get();
        const data = snapshot.data() as Record<string, unknown> | undefined;
        if (!(snapshot.exists && data) || data.deletedAt != null) {
            return null;
        }
        return {
            board: this.toDTO(snapshot.id, data),
            sync: toBoardSyncState(data),
        };
    }

    /** Writes the instant only if the last one is older than `intervalMs`; never moves the revision. */
    private async claimInterval(
        boardId: string,
        field: "pullRequestCheckedAt" | "clockMovedAt",
        now: Date,
        intervalMs: number
    ): Promise<boolean> {
        if (!isUsableDocumentId(boardId)) {
            return false;
        }
        const ref = this.db.collection(this.table).doc(boardId);
        return await this.db.runTransaction(async (transaction) => {
            const snapshot = await transaction.get(ref);
            const data = snapshot.data();
            if (!(snapshot.exists && data) || data.deletedAt != null) {
                return false;
            }
            const last = toBoardSyncState(data)[field];
            if (last !== null && now.getTime() - last.getTime() < intervalMs) {
                return false;
            }
            transaction.update(ref, { [field]: now });
            return true;
        });
    }

    claimPullRequestCheck(
        boardId: string,
        now: Date,
        intervalMs: number
    ): Promise<boolean> {
        return this.claimInterval(
            boardId,
            "pullRequestCheckedAt",
            now,
            intervalMs
        );
    }

    claimClock(
        boardId: string,
        now: Date,
        intervalMs: number
    ): Promise<boolean> {
        return this.claimInterval(boardId, "clockMovedAt", now, intervalMs);
    }

    /** Inequality on one field, so no composite index; a board whose count is `null` stays out. */
    async listWithActiveRuns(): Promise<
        { board: BoardDTO; sync: BoardSyncState }[]
    > {
        const snapshot = await this.db
            .collection(this.table)
            .where("activeRunCount", ">", 0)
            .get();
        return snapshot.docs
            .filter((doc) => doc.data().deletedAt == null)
            .map((doc) => {
                const data = doc.data() as Record<string, unknown>;
                return {
                    board: this.toDTO(doc.id, data),
                    sync: toBoardSyncState(data),
                };
            });
    }

    /** Leaves an already paused board as it is, so who paused and when stay the first ones. */
    async pauseDispatches(
        id: string,
        by: RunPerson,
        now: Date
    ): Promise<{ board: BoardDTO; changed: boolean } | null> {
        if (!isUsableDocumentId(id)) {
            return null;
        }
        const ref = this.db.collection(this.table).doc(id);
        return await this.db.runTransaction(async (transaction) => {
            const snapshot = await transaction.get(ref);
            const data = snapshot.data();
            if (!(snapshot.exists && data) || data.deletedAt != null) {
                return null;
            }
            const board = this.toDTO(snapshot.id, data);
            if (board.dispatchPause !== null) {
                return { board, changed: false };
            }
            transaction.update(ref, {
                dispatchPause: { pausedAt: now, pausedBy: by },
                updatedAt: now,
            });
            return {
                board: {
                    ...board,
                    dispatchPause: {
                        pausedAt: now.toISOString(),
                        pausedBy: by,
                    },
                },
                changed: true,
            };
        });
    }

    async resumeDispatches(
        id: string,
        now: Date
    ): Promise<{ board: BoardDTO; changed: boolean } | null> {
        if (!isUsableDocumentId(id)) {
            return null;
        }
        const ref = this.db.collection(this.table).doc(id);
        return await this.db.runTransaction(async (transaction) => {
            const snapshot = await transaction.get(ref);
            const data = snapshot.data();
            if (!(snapshot.exists && data) || data.deletedAt != null) {
                return null;
            }
            const board = this.toDTO(snapshot.id, data);
            if (board.dispatchPause === null) {
                return { board, changed: false };
            }
            transaction.update(ref, { dispatchPause: null, updatedAt: now });
            return { board: { ...board, dispatchPause: null }, changed: true };
        });
    }

    /** The boards behind these ids, skipping the ones that are gone. */
    async listByIds(ids: string[]): Promise<BoardDTO[]> {
        const usable = [...new Set(ids)].filter((id) => isUsableDocumentId(id));
        if (usable.length === 0) {
            return [];
        }
        const snapshots = await this.db.getAll(
            ...usable.map((id) => this.db.collection(this.table).doc(id))
        );
        return snapshots.flatMap((snapshot) => {
            const data = snapshot.data() as Record<string, unknown> | undefined;
            if (!(snapshot.exists && data) || data.deletedAt != null) {
                return [];
            }
            return [this.toDTO(snapshot.id, data)];
        });
    }

    /** One board per repository keeps this list small, so it is not paginated. */
    async listByOwner(userId: string): Promise<BoardDTO[]> {
        if (!userId) {
            return [];
        }
        const snapshot = await this.ownedBy(userId)
            .where("deletedAt", "==", null)
            .get();

        return snapshot.docs
            .map((docSnap) =>
                this.toDTO(
                    docSnap.id,
                    docSnap.data() as Record<string, unknown>
                )
            )
            .sort((left, right) =>
                right.createdAt.localeCompare(left.createdAt)
            );
    }

    /**
     * The id is derived from the repository, so `create()` is what enforces one board per
     * repository: a second import, even a concurrent one, fails with ALREADY_EXISTS.
     * The owner's member document goes in the same batch, so neither exists without the
     * other. `null` means the id was taken.
     */
    async createForRepository(
        id: string,
        input: BoardRecordInput,
        ownerMember: MemberWrite
    ): Promise<BoardDTO | null> {
        const createdAt = new Date();
        const document = {
            ...boardMapper.toPersistence(input),
            createdAt,
            updatedAt: createdAt,
            deletedAt: null,
        };

        try {
            const batch = this.db.batch();
            batch.create(this.db.collection(this.table).doc(id), document);
            batch.create(
                this.db.collection(BOARD_MEMBER_TABLE).doc(ownerMember.id),
                ownerMember.document
            );
            await batch.commit();
        } catch (error) {
            if (isAlreadyExistsError(error)) {
                return null;
            }
            throw error;
        }

        return boardMapper.toDTO({ id, ...document });
    }

    async recordKitVersion(
        id: string,
        kitVersion: number | null
    ): Promise<void> {
        await this.db
            .collection(this.table)
            .doc(id)
            .update({ kitVersion, updatedAt: new Date() });
    }

    async applyReload(id: string, patch: BoardReloadPatch): Promise<void> {
        await this.db
            .collection(this.table)
            .doc(id)
            .update({
                ...boardMapper.toPersistence(patch),
                updatedAt: new Date(),
            });
    }

    /** Stores what the last backlog sync read, and answers it as the board shows it. */
    async recordBacklogSync(
        id: string,
        sync: BoardBacklogSyncInput
    ): Promise<BoardBacklogSyncDTO> {
        await this.db
            .collection(this.table)
            .doc(id)
            .update({ backlogSync: sync, updatedAt: new Date() });
        return { ...sync, syncedAt: sync.syncedAt.toISOString() };
    }

    async updateStageSettings(
        id: string,
        stageSettings: BoardStageSettingsDTO,
        columnColors?: BoardColumnColorsDTO
    ): Promise<BoardDTO | null> {
        await this.db
            .collection(this.table)
            .doc(id)
            .update({
                stageSettings,
                ...(columnColors ? { columnColors } : {}),
                updatedAt: new Date(),
            });
        return this.findById(id);
    }

    async updateDiscoverySettings(
        id: string,
        discoverySettings: BoardDiscoverySettingsDTO
    ): Promise<BoardDTO | null> {
        await this.db
            .collection(this.table)
            .doc(id)
            .update({ discoverySettings, updatedAt: new Date() });
        return this.findById(id);
    }

    async updateFlowSettings(
        id: string,
        flowSettings: BoardFlowOverrides
    ): Promise<BoardDTO | null> {
        await this.db
            .collection(this.table)
            .doc(id)
            .update({ flowSettings, updatedAt: new Date() });
        return this.findById(id);
    }

    /** Saving it on is turning it on again: the owner becomes whoever saved, and earlier slots never fire. */
    async saveCycleSchedule(
        id: string,
        input: CycleScheduleInput,
        by: CycleScheduleOwner,
        now: Date
    ): Promise<BoardDTO | null> {
        if (!isUsableDocumentId(id)) {
            return null;
        }
        const ref = this.db.collection(this.table).doc(id);
        return await this.db.runTransaction(async (transaction) => {
            const snapshot = await transaction.get(ref);
            const data = snapshot.data();
            if (!(snapshot.exists && data) || data.deletedAt != null) {
                return null;
            }
            const previous = asRecord(data.cycleSchedule);
            const cycleSchedule = {
                ...input,
                owner: input.enabled
                    ? by
                    : (toCycleScheduleOwner(previous.owner) ?? null),
                armedAt: input.enabled ? now : (previous.armedAt ?? now),
                disabledReason: null,
                lastRun: previous.lastRun ?? null,
                updatedAt: now,
            };
            transaction.update(ref, { cycleSchedule, updatedAt: now });
            return this.toDTO(snapshot.id, { ...data, cycleSchedule });
        });
    }

    /** The boards whose schedule is on; equality on one field, so no composite index. */
    async listWithCycleScheduleOn(): Promise<BoardDTO[]> {
        const snapshot = await this.db
            .collection(this.table)
            .where("cycleSchedule.enabled", "==", true)
            .get();
        return snapshot.docs
            .filter((doc) => doc.data().deletedAt == null)
            .map((doc) =>
                this.toDTO(doc.id, doc.data() as Record<string, unknown>)
            );
    }

    /**
     * Takes the slot in a transaction: `null` when the schedule is off, was saved after the slot, or the
     * slot was already taken.
     * Writes `lastRun` as `pending` before anything else runs, so two clocks never start two cycles.
     */
    async claimCycleScheduleSlot(
        id: string,
        slot: Date,
        now: Date
    ): Promise<ClaimedCycleSchedule | null> {
        if (!isUsableDocumentId(id)) {
            return null;
        }
        const ref = this.db.collection(this.table).doc(id);
        return await this.db.runTransaction(async (transaction) => {
            const snapshot = await transaction.get(ref);
            const data = snapshot.data();
            if (!(snapshot.exists && data) || data.deletedAt != null) {
                return null;
            }
            const stored = asRecord(data.cycleSchedule);
            const owner = toCycleScheduleOwner(stored.owner);
            const taken = slotMs(asRecord(stored.lastRun).slot);
            const armedAt = slotMs(stored.armedAt);
            if (
                stored.enabled !== true ||
                owner === null ||
                (armedAt !== null && slot.getTime() < armedAt) ||
                (taken !== null && taken >= slot.getTime())
            ) {
                return null;
            }
            const lastRun = {
                slot,
                outcome: "pending",
                code: null,
                cycleId: null,
                at: now,
            };
            transaction.update(ref, { "cycleSchedule.lastRun": lastRun });
            const schedule = toCycleSchedule({ ...stored, lastRun }, now);
            return schedule === null ? null : { schedule, owner };
        });
    }

    /** Writes the result only while the stored `lastRun.slot` is still `slot`. */
    async recordCycleScheduleRun(
        id: string,
        slot: Date,
        result: ScheduleRunResult,
        now: Date
    ): Promise<void> {
        if (!isUsableDocumentId(id)) {
            return;
        }
        const ref = this.db.collection(this.table).doc(id);
        await this.db.runTransaction(async (transaction) => {
            const snapshot = await transaction.get(ref);
            const stored = asRecord(snapshot.data()?.cycleSchedule);
            if (slotMs(asRecord(stored.lastRun).slot) !== slot.getTime()) {
                return;
            }
            transaction.update(ref, {
                "cycleSchedule.lastRun": {
                    slot,
                    outcome: result.outcome,
                    code: result.code ?? null,
                    cycleId: result.cycleId ?? null,
                    at: now,
                },
            });
        });
    }

    async disableCycleSchedule(
        id: string,
        reason: "owner_lost",
        now: Date
    ): Promise<void> {
        await this.db.collection(this.table).doc(id).update({
            "cycleSchedule.enabled": false,
            "cycleSchedule.disabledReason": reason,
            "cycleSchedule.updatedAt": now,
        });
    }

    /**
     * Takes the lease and counts one attempt. `null` when the queue is empty, another process
     * holds it, its wait is not over or the attempts ran out; in that last case it is dropped.
     */
    async claimReleaseQueue(
        boardId: string,
        now: Date
    ): Promise<ReleaseClaim | null> {
        if (!isUsableDocumentId(boardId)) {
            return null;
        }
        const ref = this.db.collection(this.table).doc(boardId);
        return await this.db.runTransaction(async (transaction) => {
            const snapshot = await transaction.get(ref);
            const data = snapshot.data();
            if (!(snapshot.exists && data) || data.deletedAt != null) {
                return null;
            }
            const queue = toReleaseQueue(data.releaseQueue);
            if (queue === null || !isReleaseDue(queue, now)) {
                return null;
            }
            if (queue.attempts >= RELEASE_MAX_ATTEMPTS) {
                transaction.update(ref, { releaseQueue: FieldValue.delete() });
                logEvent("orchestrator", "release_gave_up", { boardId });
                return null;
            }
            const attempt = queue.attempts + 1;
            transaction.update(ref, {
                releaseQueue: {
                    slugs: queue.slugs,
                    attempts: attempt,
                    leaseUntil: new Date(now.getTime() + RELEASE_LEASE_MS),
                    nextAttemptAt: null,
                },
            });
            return {
                board: this.toDTO(snapshot.id, data),
                slugs: queue.slugs,
                attempt,
            };
        });
    }

    /** Drops the done slugs and frees the lease. Answers whether others arrived meanwhile. */
    async finishReleaseQueue(
        boardId: string,
        slugs: string[]
    ): Promise<boolean> {
        const ref = this.db.collection(this.table).doc(boardId);
        return await this.db.runTransaction(async (transaction) => {
            const data = (await transaction.get(ref)).data();
            const queue = toReleaseQueue(data?.releaseQueue);
            if (queue === null) {
                return false;
            }
            const left = queue.slugs.filter((slug) => !slugs.includes(slug));
            transaction.update(ref, {
                releaseQueue:
                    left.length === 0
                        ? FieldValue.delete()
                        : {
                              slugs: left,
                              attempts: 0,
                              leaseUntil: null,
                              nextAttemptAt: null,
                          },
            });
            return left.length > 0;
        });
    }

    /**
     * Frees the lease and waits until `nextAttemptAt`. A delivery that arrived meanwhile does
     * not wait: the answer is `true` and the queue is due right away.
     */
    async postponeReleaseQueue(
        boardId: string,
        claimed: string[],
        nextAttemptAt: Date
    ): Promise<boolean> {
        const ref = this.db.collection(this.table).doc(boardId);
        return await this.db.runTransaction(async (transaction) => {
            const data = (await transaction.get(ref)).data();
            const queue = toReleaseQueue(data?.releaseQueue);
            if (queue === null) {
                return false;
            }
            const arrived = queue.slugs.some((slug) => !claimed.includes(slug));
            transaction.update(ref, {
                "releaseQueue.leaseUntil": null,
                "releaseQueue.nextAttemptAt": arrived ? null : nextAttemptAt,
            });
            return arrived;
        });
    }

    /** Queues a card for another try, for a sync that could not check the role. */
    async requestRelease(boardId: string, slug: string): Promise<void> {
        await this.db
            .collection(this.table)
            .doc(boardId)
            .set(releaseQueueEntry(slug), { merge: true });
    }

    /** The link each id has for `userId`: their own board, someone else's, or none. */
    async linksFor(
        ids: string[],
        userId: string
    ): Promise<Map<string, RepositoryBoardLink>> {
        const links = new Map<string, RepositoryBoardLink>();
        const usable = ids.filter((id) => isUsableDocumentId(id));
        for (const id of ids) {
            links.set(id, null);
        }
        if (usable.length === 0) {
            return links;
        }

        const snapshots = await this.db.getAll(
            ...usable.map((id) => this.db.collection(this.table).doc(id))
        );
        for (const snapshot of snapshots) {
            if (!snapshot.exists) {
                continue;
            }
            const data = snapshot.data() as Record<string, unknown>;
            if (data.deletedAt != null) {
                continue;
            }
            links.set(
                snapshot.id,
                data.ownerUserId === userId ? { boardId: snapshot.id } : "taken"
            );
        }
        return links;
    }
}

export const boardRepository = new BoardRepository();
