import {
    appendSessionEvents,
    lastToolAction,
    maskSessionSecrets,
    type RunLastAction,
    type RunSessionEvent,
    runSessionExpiresAt,
} from "@repo/kanban-contract";
import type {
    DocumentReference,
    DocumentSnapshot,
    Firestore,
    Transaction,
} from "firebase-admin/firestore";
import db from "../infra/database";
import type { RunRecord } from "../mappers/run.mapper";
import {
    RUN_SESSION_TABLE,
    type RunSessionRecord,
    runSessionMapper,
} from "../mappers/run-session.mapper";
import { BaseRepository } from "./base.repository";

export const runSessionRef = (
    firestore: Firestore,
    runId: string
): DocumentReference => firestore.collection(RUN_SESSION_TABLE).doc(runId);

export type SessionWriteInput = {
    run: Pick<RunRecord, "id" | "boardId" | "cardId" | "slug" | "stageKey">;
    stored: DocumentSnapshot;
    events: RunSessionEvent[];
    close?: boolean;
    now: Date;
};

export type SessionWriteResult = {
    lastSeq: number | null;
    lastAction: RunLastAction | null;
};

export const maskEvent = (event: RunSessionEvent): RunSessionEvent => {
    if (event.kind === "text" || event.kind === "message") {
        return { ...event, text: maskSessionSecrets(event.text) };
    }
    if (event.kind === "tool") {
        return { ...event, detail: maskSessionSecrets(event.detail) };
    }
    return {
        ...event,
        detail: maskSessionSecrets(event.detail),
        rules: event.rules.map(maskSessionSecrets),
    };
};

/**
 * Merges a batch into the run's session inside the transaction that already checked the run's
 * owner. The snapshot must be read before any write of the transaction. Answers the last
 * sequence number the board holds (`null` when no session exists and nothing was written) and
 * the last masked tool action among the events this write added.
 */
export function writeSessionInTransaction(
    transaction: Transaction,
    ref: DocumentReference,
    input: SessionWriteInput
): SessionWriteResult {
    const { run, stored, events, now } = input;
    const current = stored.exists
        ? runSessionMapper.toDTO({ id: stored.id, ...stored.data() })
        : null;
    if (current?.closedAt) {
        return { lastSeq: current.lastSeq, lastAction: null };
    }
    if (current === null && events.length === 0) {
        return { lastSeq: null, lastAction: null };
    }

    const masked = events.map(maskEvent);
    const merged = appendSessionEvents(
        {
            events: current?.events ?? [],
            lastSeq: current?.lastSeq ?? 0,
            droppedCount: current?.droppedCount ?? 0,
        },
        masked
    );
    if (current !== null && merged.appended === 0 && !input.close) {
        return { lastSeq: current.lastSeq, lastAction: null };
    }

    transaction.set(
        ref,
        {
            runId: run.id,
            boardId: run.boardId,
            cardId: run.cardId,
            slug: run.slug,
            stageKey: run.stageKey,
            events: merged.events,
            lastSeq: merged.lastSeq,
            droppedCount: merged.droppedCount,
            truncated: merged.truncated,
            updatedAt: now,
            ...(input.close ? { closedAt: now } : {}),
            ...(current === null
                ? {
                      createdAt: now,
                      expiresAt: runSessionExpiresAt(now),
                      closedAt: input.close ? now : null,
                      deletedAt: null,
                  }
                : {}),
        },
        { merge: true }
    );
    const lastSeq = current?.lastSeq ?? 0;
    return {
        lastSeq: merged.lastSeq,
        lastAction: lastToolAction(
            masked.filter((event) => event.seq > lastSeq)
        ),
    };
}

/** Sessions are written only by the runner's transactions; the board reads them by run id. */
class RunSessionRepository extends BaseRepository<RunSessionRecord> {
    constructor() {
        super(db, RUN_SESSION_TABLE, runSessionMapper);
    }
}

export const runSessionRepository = new RunSessionRepository();
