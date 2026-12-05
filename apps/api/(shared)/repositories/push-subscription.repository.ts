import { isUsableDocumentId } from "@/(shared)/lib/pagination";
import db from "../infra/database";
import {
    PUSH_SUBSCRIPTION_TABLE,
    type PushSubscriptionRecord,
    pushSubscriptionMapper,
} from "../mappers/push-subscription.mapper";
import { BaseRepository } from "./base.repository";

/** Firestore's `in` filter takes up to 30 values. */
const IN_QUERY_MAX = 30;
/** Firestore refuses a batch with more than 500 writes. */
const BATCH_MAX = 500;

export type PushSubscriptionInput = Omit<
    PushSubscriptionRecord,
    "id" | "createdAt" | "updatedAt"
>;

const chunksOf = <T>(items: T[], size: number): T[][] => {
    const chunks: T[][] = [];
    for (let index = 0; index < items.length; index += size) {
        chunks.push(items.slice(index, index + size));
    }
    return chunks;
};

/**
 * Subscriptions are deleted for real, not softly: a removed endpoint has no history worth
 * keeping, and the person asked for it to go.
 */
class PushSubscriptionRepository extends BaseRepository<PushSubscriptionRecord> {
    constructor() {
        super(db, PUSH_SUBSCRIPTION_TABLE, pushSubscriptionMapper);
    }

    async listByUser(userId: string): Promise<PushSubscriptionRecord[]> {
        const snapshot = await this.db
            .collection(this.table)
            .where("userId", "==", userId)
            .get();
        return snapshot.docs.map((docSnap) =>
            this.toDTO(docSnap.id, docSnap.data())
        );
    }

    /** One query per 30 people, for the send of a whole board's notices. */
    async listByUsers(userIds: string[]): Promise<PushSubscriptionRecord[]> {
        const snapshots = await Promise.all(
            chunksOf(userIds, IN_QUERY_MAX).map((chunk) =>
                this.db
                    .collection(this.table)
                    .where("userId", "in", chunk)
                    .get()
            )
        );
        return snapshots.flatMap((snapshot) =>
            snapshot.docs.map((docSnap) =>
                this.toDTO(docSnap.id, docSnap.data())
            )
        );
    }

    /** Overwrites: the same browser subscribing again, or under another account, is one document. */
    async upsert(
        id: string,
        input: PushSubscriptionInput,
        now: Date
    ): Promise<PushSubscriptionRecord> {
        const ref = this.db.collection(this.table).doc(id);
        return await this.db.runTransaction(async (transaction) => {
            const existing = await transaction.get(ref);
            const createdAt = existing.exists
                ? (existing.data()?.createdAt ?? now)
                : now;
            const document = {
                ...pushSubscriptionMapper.toPersistence(input),
                createdAt,
                updatedAt: now,
            };
            transaction.set(ref, document);
            return this.toDTO(id, document);
        });
    }

    /** Someone else's id reads as missing. */
    async deleteOwned(id: string, userId: string): Promise<boolean> {
        if (!isUsableDocumentId(id)) {
            return false;
        }
        const ref = this.db.collection(this.table).doc(id);
        return await this.db.runTransaction(async (transaction) => {
            const snapshot = await transaction.get(ref);
            if (!snapshot.exists || snapshot.data()?.userId !== userId) {
                return false;
            }
            transaction.delete(ref);
            return true;
        });
    }

    async deleteMany(ids: string[]): Promise<void> {
        for (const chunk of chunksOf(ids, BATCH_MAX)) {
            const batch = this.db.batch();
            for (const id of chunk) {
                batch.delete(this.db.collection(this.table).doc(id));
            }
            await batch.commit();
        }
    }
}

export const pushSubscriptionRepository = new PushSubscriptionRepository();
