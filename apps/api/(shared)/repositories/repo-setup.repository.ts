import {
    ACTIVE_REPO_SETUP_STATUSES,
    type RepoSetupStatus,
} from "@repo/kanban-contract";
import db from "../infra/database";
import {
    REPO_SETUP_TABLE,
    type RepoSetupRecord,
    repoSetupMapper,
} from "../mappers/repo-setup.mapper";
import { BaseRepository } from "./base.repository";

export type NewRepoSetup = Omit<
    RepoSetupRecord,
    "id" | "createdAt" | "updatedAt" | "leaseUntil" | "prCheckedAt"
>;

export type RepoSetupPatch = Partial<
    Omit<
        RepoSetupRecord,
        "id" | "createdAt" | "updatedAt" | "leaseUntil" | "prCheckedAt"
    >
> & { prCheckedAt?: Date | null; leaseUntil?: Date | null };

class RepoSetupRepository extends BaseRepository<RepoSetupRecord> {
    constructor() {
        super(db, REPO_SETUP_TABLE, repoSetupMapper);
    }

    async findById(id: string): Promise<RepoSetupRecord | null> {
        const snapshot = await this.db.collection(this.table).doc(id).get();
        const data = snapshot.data();
        return data ? this.toDTO(snapshot.id, data) : null;
    }

    /** Refuses with `"in_progress"` when a preparation is still active; a failed or closed one is overwritten. */
    async openForRepository(
        id: string,
        document: NewRepoSetup,
        now: Date
    ): Promise<RepoSetupRecord | "in_progress"> {
        const ref = this.db.collection(this.table).doc(id);
        return await this.db.runTransaction(async (transaction) => {
            const snapshot = await transaction.get(ref);
            const current = snapshot.data();
            if (
                current &&
                ACTIVE_REPO_SETUP_STATUSES.includes(
                    current.status as RepoSetupStatus
                )
            ) {
                return "in_progress" as const;
            }
            const stored = {
                ...document,
                leaseUntil: null,
                prCheckedAt: null,
                createdAt: now,
                updatedAt: now,
            };
            transaction.set(ref, stored);
            return this.toDTO(id, stored);
        });
    }

    /** Takes the write lease when nobody holds it; `false` means another execution is advancing. */
    async claimLease(id: string, now: Date, leaseMs: number): Promise<boolean> {
        const ref = this.db.collection(this.table).doc(id);
        return await this.db.runTransaction(async (transaction) => {
            const snapshot = await transaction.get(ref);
            const data = snapshot.data();
            if (!data || data.status !== "writing") {
                return false;
            }
            const until = data.leaseUntil as
                | { toMillis?: () => number }
                | Date
                | null;
            const untilMs =
                until instanceof Date
                    ? until.getTime()
                    : (until?.toMillis?.() ?? 0);
            if (untilMs > now.getTime()) {
                return false;
            }
            transaction.update(ref, {
                leaseUntil: new Date(now.getTime() + leaseMs),
                updatedAt: now,
            });
            return true;
        });
    }

    async save(id: string, patch: RepoSetupPatch, now: Date): Promise<void> {
        await this.db
            .collection(this.table)
            .doc(id)
            .update({ ...patch, updatedAt: now });
    }

    async deleteForRepository(id: string): Promise<void> {
        await this.db.collection(this.table).doc(id).delete();
    }
}

export const repoSetupRepository = new RepoSetupRepository();
