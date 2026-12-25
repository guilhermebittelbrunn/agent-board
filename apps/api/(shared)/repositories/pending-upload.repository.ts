import type {
    DocumentReference,
    Firestore,
    Transaction,
} from "firebase-admin/firestore";
import { objectIdOf } from "@/(shared)/lib/object-path";
import { isUsableDocumentId } from "@/(shared)/lib/pagination";
import db from "../infra/database";
import {
    PENDING_UPLOAD_TABLE,
    type PendingUploadRecord,
    pendingUploadMapper,
} from "../mappers/pending-upload.mapper";
import { BaseRepository } from "./base.repository";

export type UploadClaim = {
    ownerId: string;
    boardId: string;
    ids: string[];
};

/**
 * Reads come before writes in a transaction: this answers the refs, which the caller
 * deletes with its own writes. `null` when any file is not the person's, belongs to
 * another board, was already linked or is being removed.
 */
export async function readClaim(
    transaction: Transaction,
    database: Firestore,
    claim: UploadClaim
): Promise<DocumentReference[] | null> {
    const refs = claim.ids.map((id) =>
        database.collection(PENDING_UPLOAD_TABLE).doc(id)
    );
    const snapshots = await Promise.all(
        refs.map((ref) => transaction.get(ref))
    );
    const usable = snapshots.every((snapshot) => {
        const data = snapshot.data();
        return (
            data?.ownerId === claim.ownerId &&
            data.boardId === claim.boardId &&
            data.removing !== true
        );
    });
    return usable ? refs : null;
}

class PendingUploadRepository extends BaseRepository<PendingUploadRecord> {
    constructor() {
        super(db, PENDING_UPLOAD_TABLE, pendingUploadMapper);
    }

    async register(input: {
        path: string;
        ownerId: string;
        boardId: string;
        removeAfter: Date;
    }): Promise<void> {
        await this.db
            .collection(this.table)
            .doc(objectIdOf(input.path))
            .set({ ...input, removing: false, createdAt: new Date() });
    }

    /** Oldest first, up to `limit`. */
    async listDue(now: Date, limit: number): Promise<PendingUploadRecord[]> {
        const snapshot = await this.db
            .collection(this.table)
            .where("removeAfter", "<=", now)
            .orderBy("removeAfter", "asc")
            .limit(limit)
            .get();
        return snapshot.docs.map((docSnap) =>
            this.toDTO(docSnap.id, docSnap.data() as Record<string, unknown>)
        );
    }

    /** `false` when the file was linked in the meantime; after `true` nobody can link it. */
    async markRemoving(id: string): Promise<boolean> {
        const ref = this.db.collection(this.table).doc(id);
        return await this.db.runTransaction(async (transaction) => {
            const snapshot = await transaction.get(ref);
            if (!snapshot.exists) {
                return false;
            }
            transaction.update(ref, { removing: true });
            return true;
        });
    }

    async remove(id: string): Promise<void> {
        if (isUsableDocumentId(id)) {
            await this.purge(id);
        }
    }
}

export const pendingUploadRepository = new PendingUploadRepository();
