import {
    type DocumentData,
    FieldValue,
    type Firestore,
    type Transaction,
    type WriteBatch,
} from "firebase-admin/firestore";

const BOARD_TABLE = "board";

export type BoardRevisionOptions = {
    now: Date;
    /** How many runs the write opens (+1) or closes (-1). */
    activeRuns?: number;
    /** `false` when the write touches no card nor cycle, only the run count. */
    revise?: boolean;
    /** Other board fields the same transaction writes, kept in one write per document. */
    extra?: DocumentData;
};

/**
 * Every write to a card or a cycle moves the board revision in the same transaction or
 * batch, which is what lets a board read answer "nothing changed" without reading cards.
 */
export function boardRevisionPatch({
    now,
    activeRuns,
    revise,
}: BoardRevisionOptions): DocumentData {
    return {
        ...(revise === false
            ? {}
            : { revision: FieldValue.increment(1), revisedAt: now }),
        ...(activeRuns
            ? { activeRunCount: FieldValue.increment(activeRuns) }
            : {}),
    };
}

/** Queues a delivery, merged into the board write; a new one does not inherit attempts or waits. */
export const releaseQueueEntry = (slug: string): DocumentData => ({
    releaseQueue: {
        slugs: FieldValue.arrayUnion(slug),
        attempts: 0,
        nextAttemptAt: null,
    },
});

const boardRef = (db: Firestore, boardId: string) =>
    db.collection(BOARD_TABLE).doc(boardId);

/** Merged instead of updated: a card write must not fail because of the counter. */
export function bumpBoardInTransaction(
    transaction: Transaction,
    db: Firestore,
    boardId: string,
    options: BoardRevisionOptions
): void {
    if (boardId === "") {
        return;
    }
    const patch = { ...boardRevisionPatch(options), ...options.extra };
    if (Object.keys(patch).length > 0) {
        transaction.set(boardRef(db, boardId), patch, { merge: true });
    }
}

export function bumpBoardInBatch(
    batch: WriteBatch,
    db: Firestore,
    boardId: string,
    now: Date
): void {
    batch.set(boardRef(db, boardId), boardRevisionPatch({ now }), {
        merge: true,
    });
}
