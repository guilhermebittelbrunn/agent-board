import type {
    DocumentReference,
    Firestore,
    Transaction,
} from "firebase-admin/firestore";
import { CARD_TABLE } from "../mappers/card.mapper";
import { CARD_EVENT_TABLE } from "../mappers/card-event.mapper";
import type { RunRecord } from "../mappers/run.mapper";
import { bumpBoardInTransaction } from "./board-revision";

export type ConfirmedDeliveries = {
    /** Ids to drop from the run's waiting list. */
    ids: string[];
    events: DocumentReference[];
};

/**
 * Reads the comments a runner says its session took, ignoring ids the run is not waiting on.
 * Runs before the transaction's first write, as Firestore requires.
 */
export async function readConfirmedDeliveries(
    transaction: Transaction,
    db: Firestore,
    run: RunRecord,
    delivered: string[] | undefined
): Promise<ConfirmedDeliveries> {
    const ids =
        run.runnerFinishedAt === null
            ? [...new Set(delivered ?? [])].filter((id) =>
                  run.pendingMessages.includes(id)
              )
            : [];
    const snapshots = await Promise.all(
        ids.map((id) =>
            transaction.get(db.collection(CARD_EVENT_TABLE).doc(id))
        )
    );
    return {
        ids,
        events: snapshots.filter((snap) => snap.exists).map((snap) => snap.ref),
    };
}

/** Marks the comments as delivered and moves the card, so open screens read the new state. */
export function writeConfirmedDeliveries(
    transaction: Transaction,
    db: Firestore,
    input: { run: RunRecord; confirmed: ConfirmedDeliveries; now: Date }
): void {
    const { run, confirmed, now } = input;
    if (confirmed.events.length === 0) {
        return;
    }
    for (const ref of confirmed.events) {
        transaction.update(ref, {
            "delivery.status": "delivered",
            "delivery.deliveredAt": now,
            updatedAt: now,
        });
    }
    transaction.update(db.collection(CARD_TABLE).doc(run.cardId), {
        updatedAt: now,
    });
    bumpBoardInTransaction(transaction, db, run.boardId, { now });
}

/**
 * For the transaction that closes a run: whatever the session did not confirm reads as not
 * delivered. The run keeps the ids, so a confirmation that arrives late is still recognised.
 */
export function markPendingUndelivered(
    transaction: Transaction,
    db: Firestore,
    input: { pendingMessages: string[]; now: Date }
): void {
    for (const id of input.pendingMessages) {
        transaction.update(db.collection(CARD_EVENT_TABLE).doc(id), {
            "delivery.status": "undelivered",
            updatedAt: input.now,
        });
    }
}
