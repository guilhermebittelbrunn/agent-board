import {
    type Answer,
    type ArtifactImageType,
    boardActivityExpiresAt,
    type CardEventAuthor,
    RUN_PENDING_MESSAGES_MAX,
    type RunPerson,
    type StageSuggestion,
} from "@repo/kanban-contract";
import type { CardEventDTO } from "@repo/sdk/src/types";
import { normalizeFirestoreInstant } from "@repo/shared/utils";
import { type AnswerRefusal, planAnswer } from "@/(shared)/lib/card-events";
import { commentAttachmentPath, objectIdOf } from "@/(shared)/lib/object-path";
import { isUsableDocumentId } from "@/(shared)/lib/pagination";
import db from "../infra/database";
import {
    CARD_TABLE,
    type CardRecord,
    cardMapper,
    coverAfterUpload,
} from "../mappers/card.mapper";
import {
    CARD_EVENT_TABLE,
    type CardEventAttachment,
    type CardEventWrite,
    cardEventDocument,
    cardEventMapper,
    type DecisionReviewDocument,
    type SuggestionStateDocument,
} from "../mappers/card-event.mapper";
import { PENDING_UPLOAD_TABLE } from "../mappers/pending-upload.mapper";
import {
    RUN_TABLE,
    type RunRecord,
    runMapper,
    toRunPerson,
} from "../mappers/run.mapper";
import { BaseRepository } from "./base.repository";
import { bumpBoardInTransaction } from "./board-revision";
import { readClaim } from "./pending-upload.repository";

export type AnswerQuestionsResult =
    | { ok: true; event: CardEventDTO; card: CardRecord }
    | { ok: false; code: AnswerRefusal };

export type LiveCommentRefusal =
    | "CARD_RUN_NOT_ACTIVE"
    | "LIVE_COMMENT_CLOUD_RUN"
    | "LIVE_COMMENT_RUNNER_OUTDATED"
    | "LIVE_COMMENT_LIMIT_REACHED";

export type AppendLiveCommentResult =
    | { ok: true; event: CardEventDTO }
    | {
          ok: false;
          code: LiveCommentRefusal | "CARD_COMMENT_ATTACHMENT_INVALID";
      };

export type AppendAgentEventResult =
    | { ok: true; event: CardEventDTO }
    | { ok: false; code: "AGENT_RUN_CLOSED" };

export type AppendImageArtifactResult =
    | { ok: true; event: CardEventDTO }
    | {
          ok: false;
          code: "AGENT_RUN_CLOSED" | "AGENT_ARTIFACT_LIMIT_REACHED";
      };

export type AppendImageArtifactCommand = {
    eventId: string;
    write: CardEventWrite & { runId: string };
    image: { contentType: ArtifactImageType; label: string | null };
    limit: number;
};

export type ReviewDecisionResult =
    | { ok: true; event: CardEventDTO }
    | {
          ok: false;
          code: "CYCLE_DECISION_NOT_FOUND" | "CYCLE_DECISION_ALREADY_APPLIED";
      };

export type SetInfraPendingDoneResult =
    | { ok: true; changed: boolean; event: CardEventDTO; text: string }
    | { ok: false; code: "CARD_INFRA_PENDING_NOT_FOUND" };

export type SuggestionRefusal =
    | "CARD_SUGGESTION_NOT_FOUND"
    | "CARD_SUGGESTION_ALREADY_DECIDED";

/** What to store for a suggestion given what is stored now: a new state, `null` to clear it, or nothing. */
export type SuggestionPlan = (
    current: SuggestionStateDocument | null,
    suggestion: StageSuggestion
) =>
    | { ok: true; next: SuggestionStateDocument | null }
    | { ok: true; unchanged: true }
    | { ok: false; code: SuggestionRefusal };

export type UpdateSuggestionStateResult =
    | {
          ok: true;
          changed: boolean;
          event: CardEventDTO;
          suggestion: StageSuggestion;
          state: SuggestionStateDocument | null;
      }
    | { ok: false; code: SuggestionRefusal };

export type DecisionRef = { eventId: string; index: number };

export type ClaimedChange = DecisionRef & {
    answer: string;
    by: RunPerson;
    at: string;
};

export type AnswerQuestionsCommand = {
    cardId: string;
    questionEventId: string;
    author: CardEventAuthor;
    answers: Answer[];
};

const byCreation = (left: CardEventDTO, right: CardEventDTO): number =>
    left.createdAt.localeCompare(right.createdAt) ||
    left.id.localeCompare(right.id);

/** `"undelivered"` is a session that could have taken the comment and has already ended. */
function liveDeliveryOf(
    run: RunRecord | null,
    cardId: string
): { status: "pending" | "undelivered" } | { code: LiveCommentRefusal } {
    if (run === null || run.cardId !== cardId) {
        return { code: "CARD_RUN_NOT_ACTIVE" };
    }
    if (run.executor === "cloud") {
        return { code: "LIVE_COMMENT_CLOUD_RUN" };
    }
    if (run.active && run.runnerId === null) {
        return { code: "CARD_RUN_NOT_ACTIVE" };
    }
    if (!run.acceptsMessages) {
        return {
            code: run.active
                ? "LIVE_COMMENT_RUNNER_OUTDATED"
                : "CARD_RUN_NOT_ACTIVE",
        };
    }
    if (!run.active || run.runnerFinishedAt !== null) {
        return { status: "undelivered" };
    }
    return run.pendingMessages.length >= RUN_PENDING_MESSAGES_MAX
        ? { code: "LIVE_COMMENT_LIMIT_REACHED" }
        : { status: "pending" };
}

type StoredReviews = Record<string, Record<string, unknown>>;

function rewriteReviews<Result>(
    stored: StoredReviews,
    refs: DecisionRef[],
    change: (
        review: Record<string, unknown>,
        ref: DecisionRef
    ) => { stored: Record<string, unknown>; result: Result } | null
): { reviews: StoredReviews; results: Result[] } {
    const reviews = { ...stored };
    const results: Result[] = [];
    for (const ref of refs) {
        const current = reviews[String(ref.index)];
        const changed = current === undefined ? null : change(current, ref);
        if (changed !== null) {
            reviews[String(ref.index)] = changed.stored;
            results.push(changed.result);
        }
    }
    return { reviews, results };
}

const EXPIRE_BATCH_SIZE = 400;

/** The suggestion at `index` of a report of this card; `undefined` for anything else. */
function suggestionOf(
    event: CardEventDTO | null,
    target: { cardId: string; index: number }
): StageSuggestion | undefined {
    return event?.type === "report" && event.cardId === target.cardId
        ? event.suggestions[target.index]
        : undefined;
}

class CardEventRepository extends BaseRepository<CardEventDTO> {
    constructor() {
        super(db, CARD_EVENT_TABLE, cardEventMapper);
    }

    private cardRef(cardId: string) {
        return this.db.collection(CARD_TABLE).doc(cardId);
    }

    /**
     * Equality filters only, so no composite index is needed; a card holds a few hundred
     * events at most, sorted here oldest first.
     */
    async listByCard(cardId: string): Promise<CardEventDTO[]> {
        const snapshot = await this.db
            .collection(this.table)
            .where("cardId", "==", cardId)
            .where("deletedAt", "==", null)
            .get();
        return snapshot.docs
            .map((docSnap) =>
                this.toDTO(
                    docSnap.id,
                    docSnap.data() as Record<string, unknown>
                )
            )
            .sort(byCreation);
    }

    /** Equality filters only, so no composite index is needed; a stage holds a handful of updates. */
    async listStageUpdates(
        cardId: string,
        stageKey: string
    ): Promise<CardEventDTO[]> {
        const snapshot = await this.db
            .collection(this.table)
            .where("cardId", "==", cardId)
            .where("type", "==", "update")
            .where("stageKey", "==", stageKey)
            .where("deletedAt", "==", null)
            .get();
        return snapshot.docs.map((docSnap) =>
            this.toDTO(docSnap.id, docSnap.data() as Record<string, unknown>)
        );
    }

    /** Person actions and answers since `since`, newest first, up to `limit`; needs the composite index on `boardId`, `type` and `createdAt`. */
    async listPersonEventsSince(
        boardId: string,
        since: Date,
        limit: number
    ): Promise<CardEventDTO[]> {
        const snapshot = await this.db
            .collection(this.table)
            .where("boardId", "==", boardId)
            .where("type", "in", ["action", "answer"])
            .where("createdAt", ">=", since)
            .orderBy("createdAt", "desc")
            .limit(limit)
            .get();
        return snapshot.docs.map((docSnap) =>
            this.toDTO(docSnap.id, docSnap.data() as Record<string, unknown>)
        );
    }

    /** The events of every card of a cycle, newest first, up to `limit`. */
    async listByCycle(cycleId: string, limit: number): Promise<CardEventDTO[]> {
        const snapshot = await this.db
            .collection(this.table)
            .where("cycleId", "==", cycleId)
            .where("deletedAt", "==", null)
            .get();
        return snapshot.docs
            .map((docSnap) =>
                this.toDTO(
                    docSnap.id,
                    docSnap.data() as Record<string, unknown>
                )
            )
            .sort((left, right) => byCreation(right, left))
            .slice(0, limit);
    }

    async findInCard(
        cardId: string,
        eventId: string
    ): Promise<CardEventDTO | null> {
        const event = await this.findById(eventId);
        return event?.cardId === cardId ? event : null;
    }

    async appendComment(
        card: CardRecord,
        author: CardEventAuthor,
        markdown: string
    ): Promise<CardEventDTO> {
        const at = new Date();
        const document = {
            ...cardEventDocument({
                boardId: card.boardId,
                cardId: card.id,
                stageKey: card.stageKey,
                lane: card.lane,
                type: "comment",
                author,
                markdown,
            }),
            createdAt: at,
            updatedAt: at,
            deletedAt: null,
        };
        const ref = await this.db.collection(this.table).add(document);
        return this.toDTO(ref.id, document);
    }

    /**
     * The comment, the card's retention marker and the end of the files' pending state are
     * written together. `null` when any file can no longer be linked.
     */
    async appendCommentWithAttachments(
        card: CardRecord,
        author: Extract<CardEventAuthor, { kind: "person" }>,
        input: { markdown: string; attachments: CardEventAttachment[] }
    ): Promise<CardEventDTO | null> {
        const at = new Date();
        const document = {
            ...cardEventDocument({
                boardId: card.boardId,
                cardId: card.id,
                stageKey: card.stageKey,
                lane: card.lane,
                type: "comment",
                author,
                markdown: input.markdown,
                attachments: input.attachments,
            }),
            createdAt: at,
            updatedAt: at,
            deletedAt: null,
        };
        const ref = this.db.collection(this.table).doc();
        const linked = await this.db.runTransaction(async (transaction) => {
            const claimed = await readClaim(transaction, this.db, {
                ownerId: author.userId,
                boardId: card.boardId,
                ids: input.attachments.map((attachment) => attachment.id),
            });
            if (claimed === null) {
                return false;
            }
            transaction.create(ref, document);
            transaction.update(this.cardRef(card.id), {
                attachmentEventId: ref.id,
            });
            for (const upload of claimed) {
                transaction.delete(upload);
            }
            return true;
        });
        return linked ? this.toDTO(ref.id, document) : null;
    }

    /** A picture of a live comment of this card, with the object it is stored as. */
    async findAttachment(
        cardId: string,
        attachmentId: string
    ): Promise<(CardEventAttachment & { path: string }) | null> {
        const event = await this.findByAttachment(attachmentId);
        if (event?.cardId !== cardId || event.author.kind !== "person") {
            return null;
        }
        const found = event.attachments.find(
            (attachment) =>
                attachment.id === attachmentId && attachment.expiredAt === null
        );
        if (!found) {
            return null;
        }
        const { id, name, contentType, size } = found;
        const path = commentAttachmentPath({
            authorId: event.author.userId,
            id,
            contentType,
        });
        return { id, name, contentType, size, path };
    }

    /** The live comment that cites the file, if any. */
    async findByAttachment(
        attachmentId: string
    ): Promise<Extract<CardEventDTO, { type: "comment" }> | null> {
        const snapshot = await this.db
            .collection(this.table)
            .where("attachmentIds", "array-contains", attachmentId)
            .limit(1)
            .get();
        const [docSnap] = snapshot.docs;
        const data = docSnap?.data();
        if (!(docSnap && data) || data.deletedAt != null) {
            return null;
        }
        const event = this.toDTO(docSnap.id, data as Record<string, unknown>);
        return event.type === "comment" ? event : null;
    }

    /**
     * Deletes the comment and registers its files for removal in one transaction, so a
     * bucket that fails right after still leaves them for the daily cleanup.
     */
    async removeCommentWithAttachments(
        event: CardEventDTO,
        paths: string[]
    ): Promise<void> {
        const at = new Date();
        const author =
            event.author.kind === "person" ? event.author.userId : "";
        await this.db.runTransaction((transaction) => {
            transaction.update(this.db.collection(this.table).doc(event.id), {
                deletedAt: at,
                updatedAt: at,
            });
            for (const path of paths) {
                transaction.set(
                    this.db
                        .collection(PENDING_UPLOAD_TABLE)
                        .doc(objectIdOf(path)),
                    {
                        path,
                        ownerId: author,
                        boardId: event.boardId,
                        removeAfter: at,
                        removing: true,
                        createdAt: at,
                    }
                );
            }
            return Promise.resolve();
        });
    }

    async markAttachmentsExpired(ids: string[], at: Date): Promise<void> {
        await this.markInBatches(ids, "attachmentsExpiredAt", at);
    }

    /**
     * Writes a comment aimed at the session of `runId`, checking the run in the same
     * transaction, so a run that closes meanwhile cannot leave the comment waiting forever.
     */
    async appendLiveComment(input: {
        card: CardRecord;
        author: Extract<CardEventAuthor, { kind: "person" }>;
        markdown: string;
        attachments: CardEventAttachment[];
        runId: string;
        now: Date;
    }): Promise<AppendLiveCommentResult> {
        const { card, runId, now } = input;
        if (!isUsableDocumentId(runId)) {
            return { ok: false, code: "CARD_RUN_NOT_ACTIVE" };
        }
        const runRef = this.db.collection(RUN_TABLE).doc(runId);
        const ref = this.db.collection(this.table).doc();
        return await this.db.runTransaction(
            async (transaction): Promise<AppendLiveCommentResult> => {
                const snap = await transaction.get(runRef);
                const data = snap.data();
                const run =
                    snap.exists && data
                        ? runMapper.toDTO({ id: snap.id, ...data })
                        : null;
                const delivery = liveDeliveryOf(run, card.id);
                if ("code" in delivery) {
                    return { ok: false, code: delivery.code };
                }
                const claimed = await readClaim(transaction, this.db, {
                    ownerId: input.author.userId,
                    boardId: card.boardId,
                    ids: input.attachments.map((attachment) => attachment.id),
                });
                if (claimed === null) {
                    return {
                        ok: false,
                        code: "CARD_COMMENT_ATTACHMENT_INVALID",
                    };
                }
                const document = {
                    ...cardEventDocument({
                        boardId: card.boardId,
                        cardId: card.id,
                        stageKey: run?.stageKey ?? card.stageKey,
                        lane: card.lane,
                        type: "comment",
                        author: input.author,
                        markdown: input.markdown,
                        attachments: input.attachments,
                        delivery: {
                            runId,
                            status: delivery.status,
                            deliveredAt: null,
                        },
                    }),
                    createdAt: now,
                    updatedAt: now,
                    deletedAt: null,
                };
                transaction.set(ref, document);
                if (claimed.length > 0) {
                    transaction.update(this.cardRef(card.id), {
                        attachmentEventId: ref.id,
                    });
                }
                for (const upload of claimed) {
                    transaction.delete(upload);
                }
                if (delivery.status === "pending") {
                    transaction.update(runRef, {
                        pendingMessages: [
                            ...(run?.pendingMessages ?? []),
                            ref.id,
                        ],
                        updatedAt: now,
                    });
                }
                return { ok: true, event: this.toDTO(ref.id, document) };
            }
        );
    }

    /** The comments a session has yet to take, oldest first; one read per id. */
    async listPendingComments(
        runId: string,
        ids: string[]
    ): Promise<Extract<CardEventDTO, { type: "comment" }>[]> {
        const events = await Promise.all(ids.map((id) => this.findById(id)));
        return events
            .filter(
                (event): event is Extract<CardEventDTO, { type: "comment" }> =>
                    event?.type === "comment" &&
                    event.delivery?.runId === runId &&
                    event.delivery.status === "pending"
            )
            .sort(byCreation);
    }

    async editComment(
        id: string,
        markdown: string
    ): Promise<CardEventDTO | null> {
        const at = new Date();
        await this.db
            .collection(this.table)
            .doc(id)
            .update({ markdown, editedAt: at, updatedAt: at });
        return this.findById(id);
    }

    async removeComment(id: string): Promise<void> {
        await this.delete(id);
    }

    /**
     * Writes an agent event. A question opens the card's pending ask in the same
     * transaction, replacing an older one still open: that one stays on the timeline
     * unanswered. A question from a run the card no longer runs is refused, so a late ask
     * cannot leave its pending ask on the card's next run. Every event moves the card's
     * `updatedAt` and the board revision, which is how an open screen learns of it.
     * With `eventId`, a second write of the same event changes nothing.
     */
    async appendAgentEvent(
        card: Pick<CardRecord, "id">,
        write: CardEventWrite,
        { eventId }: { eventId?: string } = {}
    ): Promise<AppendAgentEventResult> {
        const events = this.db.collection(this.table);
        const ref = eventId === undefined ? events.doc() : events.doc(eventId);
        const cardRef = this.cardRef(card.id);
        const at = new Date();
        const document = {
            ...cardEventDocument(write),
            createdAt: at,
            updatedAt: at,
            deletedAt: null,
        };
        const opensAsk = write.type === "question" && write.stageKey !== null;
        const written = await this.db.runTransaction(async (transaction) => {
            if (opensAsk && write.runId != null) {
                const current = await transaction.get(cardRef);
                if (current.data()?.activeRunId !== write.runId) {
                    return false;
                }
            }
            if (eventId !== undefined && (await transaction.get(ref)).exists) {
                return true;
            }
            transaction.set(ref, document);
            transaction.update(cardRef, {
                ...(opensAsk
                    ? {
                          pendingAsk: {
                              eventId: ref.id,
                              stageKey: write.stageKey,
                              count: write.questions?.length ?? 0,
                          },
                      }
                    : {}),
                updatedAt: at,
            });
            bumpBoardInTransaction(transaction, this.db, write.boardId, {
                now: at,
            });
            return true;
        });
        return written
            ? { ok: true, event: this.toDTO(ref.id, document) }
            : { ok: false, code: "AGENT_RUN_CLOSED" };
    }

    /**
     * Writes what a person did to the card. The card's `updatedAt` moves in the same
     * transaction, which is how a screen already showing the card learns of the event.
     */
    async appendPersonAction(
        write: CardEventWrite & { type: "action" }
    ): Promise<CardEventDTO> {
        const ref = this.db.collection(this.table).doc();
        const at = new Date();
        const document = {
            ...cardEventDocument({
                ...write,
                expiresAt: boardActivityExpiresAt(at),
            }),
            createdAt: at,
            updatedAt: at,
            deletedAt: null,
        };
        await this.db.runTransaction((transaction) => {
            transaction.set(ref, document);
            transaction.update(this.cardRef(write.cardId), { updatedAt: at });
            bumpBoardInTransaction(transaction, this.db, write.boardId, {
                now: at,
            });
            return Promise.resolve();
        });
        return this.toDTO(ref.id, document);
    }

    /** An id for an event written later, so a file can be stored under it first. */
    newEventId(): string {
        return this.db.collection(this.table).doc().id;
    }

    /**
     * Writes a picture event and makes it the card's cover when the card has none yet. The run must still be the
     * card's, and the count of pictures it uploaded is checked and raised in the same
     * transaction, so two uploads at once cannot both pass the limit.
     */
    async appendImageArtifact(
        cardId: string,
        command: AppendImageArtifactCommand
    ): Promise<AppendImageArtifactResult> {
        const { eventId, write, image, limit } = command;
        const ref = this.db.collection(this.table).doc(eventId);
        const cardRef = this.cardRef(cardId);
        const at = new Date();
        const document = {
            ...cardEventDocument({
                ...write,
                type: "artifact",
                artifact: { kind: "image", ...image },
            }),
            createdAt: at,
            updatedAt: at,
            deletedAt: null,
        };
        const refusal = await this.db.runTransaction(async (transaction) => {
            const current = (await transaction.get(cardRef)).data();
            if (current?.activeRunId !== write.runId) {
                return "AGENT_RUN_CLOSED" as const;
            }
            const uploads = current?.artifactUploads;
            const count =
                uploads?.runId === write.runId ? Number(uploads.count) || 0 : 0;
            if (count >= limit) {
                return "AGENT_ARTIFACT_LIMIT_REACHED" as const;
            }
            transaction.set(ref, document);
            const cover = coverAfterUpload(current?.coverImage, {
                eventId,
                ...image,
            });
            transaction.update(cardRef, {
                ...(cover ? { coverImage: cover } : {}),
                artifactUploads: { runId: write.runId, count: count + 1 },
                updatedAt: at,
            });
            bumpBoardInTransaction(transaction, this.db, write.boardId, {
                now: at,
            });
            return null;
        });
        return refusal === null
            ? { ok: true, event: this.toDTO(eventId, document) }
            : { ok: false, code: refusal };
    }

    /** Marks pictures whose objects were deleted; writing a mark twice leaves the screen as it was. */
    async markImagesExpired(ids: string[], at: Date): Promise<void> {
        await this.markInBatches(ids, "artifact.expiredAt", at);
    }

    private async markInBatches(
        ids: string[],
        field: string,
        at: Date
    ): Promise<void> {
        for (let start = 0; start < ids.length; start += EXPIRE_BATCH_SIZE) {
            const batch = this.db.batch();
            for (const id of ids.slice(start, start + EXPIRE_BATCH_SIZE)) {
                batch.update(this.db.collection(this.table).doc(id), {
                    [field]: at,
                    updatedAt: at,
                });
            }
            await batch.commit();
        }
    }

    /**
     * Answers the card's pending questions, once: the check against the pending ask and
     * the writes run in one transaction, so two people answering at once cannot both win.
     */
    async answer(
        command: AnswerQuestionsCommand
    ): Promise<AnswerQuestionsResult> {
        if (!isUsableDocumentId(command.questionEventId)) {
            return { ok: false, code: "CARD_QUESTIONS_NOT_PENDING" };
        }
        const cardRef = this.cardRef(command.cardId);
        const questionRef = this.db
            .collection(this.table)
            .doc(command.questionEventId);
        const answerRef = this.db.collection(this.table).doc();

        return await this.db.runTransaction(
            async (transaction): Promise<AnswerQuestionsResult> => {
                const [cardSnap, questionSnap] = await Promise.all([
                    transaction.get(cardRef),
                    transaction.get(questionRef),
                ]);
                const cardData = cardSnap.data();
                const card =
                    cardSnap.exists && cardData?.deletedAt == null
                        ? cardMapper.toDTO({ id: cardSnap.id, ...cardData })
                        : null;
                const questionData = questionSnap.data();
                const question =
                    questionSnap.exists && questionData?.deletedAt == null
                        ? this.toDTO(questionSnap.id, questionData ?? {})
                        : null;
                const plan = planAnswer({
                    card,
                    question,
                    questionEventId: command.questionEventId,
                    answers: command.answers,
                });
                if (!(plan.ok && card)) {
                    return {
                        ok: false,
                        code: plan.ok ? "CARD_NOT_FOUND" : plan.code,
                    };
                }

                const at = new Date();
                const document = {
                    ...cardEventDocument({
                        boardId: card.boardId,
                        cardId: card.id,
                        stageKey: plan.stageKey,
                        lane: card.lane,
                        type: "answer",
                        author: command.author,
                        answers: plan.answers,
                        questionEventId: command.questionEventId,
                    }),
                    createdAt: at,
                    updatedAt: at,
                    deletedAt: null,
                };
                transaction.set(answerRef, document);
                transaction.update(questionRef, {
                    answeredByEventId: answerRef.id,
                    updatedAt: at,
                });
                transaction.update(cardRef, {
                    pendingAsk: null,
                    updatedAt: at,
                });
                bumpBoardInTransaction(transaction, this.db, card.boardId, {
                    now: at,
                });

                return {
                    ok: true,
                    event: this.toDTO(answerRef.id, document),
                    card: {
                        ...card,
                        pendingAsk: null,
                        updatedAt: at.toISOString(),
                    },
                };
            }
        );
    }

    /**
     * Writes a person's review of one decision of a cycle's report. A review whose change
     * already sent the card back is final. The whole map is rewritten because the field
     * starts out `null`.
     */
    async reviewDecision(input: {
        boardId: string;
        cycleId: string;
        eventId: string;
        index: number;
        review: DecisionReviewDocument;
    }): Promise<ReviewDecisionResult> {
        if (!isUsableDocumentId(input.eventId)) {
            return { ok: false, code: "CYCLE_DECISION_NOT_FOUND" };
        }
        const ref = this.db.collection(this.table).doc(input.eventId);
        return await this.db.runTransaction(
            async (transaction): Promise<ReviewDecisionResult> => {
                const snap = await transaction.get(ref);
                const data = snap.data();
                const event =
                    snap.exists && data?.deletedAt == null
                        ? this.toDTO(snap.id, data ?? {})
                        : null;
                if (
                    event === null ||
                    data === undefined ||
                    event.type !== "report" ||
                    event.boardId !== input.boardId ||
                    data.cycleId !== input.cycleId ||
                    input.index >= event.decisions.length
                ) {
                    return { ok: false, code: "CYCLE_DECISION_NOT_FOUND" };
                }
                const current = event.decisionReviews[input.index];
                if (current?.appliedAt != null) {
                    return {
                        ok: false,
                        code: "CYCLE_DECISION_ALREADY_APPLIED",
                    };
                }
                const stored = (data.decisionReviews ?? {}) as Record<
                    string,
                    unknown
                >;
                const at = input.review.at;
                transaction.update(ref, {
                    decisionReviews: {
                        ...stored,
                        [String(input.index)]: input.review,
                    },
                    updatedAt: at,
                });
                bumpBoardInTransaction(transaction, this.db, input.boardId, {
                    now: at,
                });
                return {
                    ok: true,
                    event: this.toDTO(snap.id, {
                        ...data,
                        decisionReviews: {
                            ...stored,
                            [String(input.index)]: input.review,
                        },
                    }),
                };
            }
        );
    }

    /**
     * Marks one infrastructure item of a card's report as done, or opens it again. The whole
     * map is rewritten because the field starts out `null`; a mark that changes nothing
     * writes nothing.
     */
    async setInfraPendingDone(input: {
        boardId: string;
        cardId: string;
        eventId: string;
        index: number;
        done: boolean;
        by: RunPerson;
        at: Date;
    }): Promise<SetInfraPendingDoneResult> {
        if (!isUsableDocumentId(input.eventId)) {
            return { ok: false, code: "CARD_INFRA_PENDING_NOT_FOUND" };
        }
        const ref = this.db.collection(this.table).doc(input.eventId);
        return await this.db.runTransaction(
            async (transaction): Promise<SetInfraPendingDoneResult> => {
                const snap = await transaction.get(ref);
                const data = snap.data();
                const event =
                    snap.exists && data?.deletedAt == null
                        ? this.toDTO(snap.id, data ?? {})
                        : null;
                if (
                    event === null ||
                    data === undefined ||
                    event.type !== "report" ||
                    event.cardId !== input.cardId ||
                    input.index >= event.infraPending.length
                ) {
                    return { ok: false, code: "CARD_INFRA_PENDING_NOT_FOUND" };
                }
                const text = event.infraPending[input.index] ?? "";
                const key = String(input.index);
                const stored = (data.infraPendingDone ?? {}) as Record<
                    string,
                    unknown
                >;
                if ((stored[key] !== undefined) === input.done) {
                    return { ok: true, changed: false, event, text };
                }
                const { [key]: _removed, ...rest } = stored;
                const next = input.done
                    ? { ...stored, [key]: { by: input.by, at: input.at } }
                    : rest;
                transaction.update(ref, {
                    infraPendingDone: next,
                    updatedAt: input.at,
                });
                transaction.update(this.cardRef(input.cardId), {
                    updatedAt: input.at,
                });
                bumpBoardInTransaction(transaction, this.db, input.boardId, {
                    now: input.at,
                });
                return {
                    ok: true,
                    changed: true,
                    event: this.toDTO(snap.id, {
                        ...data,
                        infraPendingDone: next,
                        updatedAt: input.at,
                    }),
                    text,
                };
            }
        );
    }

    /**
     * Reads one suggestion of a card's report and stores what `plan` decides, in one
     * transaction, so two people choosing at once cannot both win. The whole map is
     * rewritten because the field starts out `null`.
     */
    async updateSuggestionState(input: {
        boardId: string;
        cardId: string;
        eventId: string;
        index: number;
        at: Date;
        plan: SuggestionPlan;
    }): Promise<UpdateSuggestionStateResult> {
        const notFound = {
            ok: false,
            code: "CARD_SUGGESTION_NOT_FOUND",
        } as const;
        if (!isUsableDocumentId(input.eventId)) {
            return notFound;
        }
        const ref = this.db.collection(this.table).doc(input.eventId);
        return await this.db.runTransaction(
            async (transaction): Promise<UpdateSuggestionStateResult> => {
                const snap = await transaction.get(ref);
                const data = snap.data();
                const event =
                    snap.exists && data?.deletedAt == null
                        ? this.toDTO(snap.id, data ?? {})
                        : null;
                const suggestion = suggestionOf(event, input);
                if (data === undefined || event === null || !suggestion) {
                    return notFound;
                }
                const key = String(input.index);
                const stored = (data.suggestionStates ?? {}) as Record<
                    string,
                    SuggestionStateDocument
                >;
                const current = stored[key] ?? null;
                const planned = input.plan(current, suggestion);
                if (!planned.ok) {
                    return planned;
                }
                if ("unchanged" in planned) {
                    return {
                        ok: true,
                        changed: false,
                        event,
                        suggestion,
                        state: current,
                    };
                }
                const { [key]: _removed, ...rest } = stored;
                const next =
                    planned.next === null
                        ? rest
                        : { ...stored, [key]: planned.next };
                transaction.update(ref, {
                    suggestionStates: next,
                    updatedAt: input.at,
                });
                transaction.update(this.cardRef(input.cardId), {
                    updatedAt: input.at,
                });
                bumpBoardInTransaction(transaction, this.db, input.boardId, {
                    now: input.at,
                });
                return {
                    ok: true,
                    changed: true,
                    event: this.toDTO(snap.id, {
                        ...data,
                        suggestionStates: next,
                        updatedAt: input.at,
                    }),
                    suggestion,
                    state: planned.next,
                };
            }
        );
    }

    /**
     * Rewrites the stored reviews `change` picks, in one transaction. `change` returns the
     * review to store and what to hand back, or `null` to leave that review alone.
     */
    private async rewriteDecisionReviews<Result>(
        refs: DecisionRef[],
        now: Date,
        change: (
            review: Record<string, unknown>,
            ref: DecisionRef
        ) => { stored: Record<string, unknown>; result: Result } | null
    ): Promise<Result[]> {
        return await this.db.runTransaction(async (transaction) => {
            const snaps = await Promise.all(
                [...new Set(refs.map((ref) => ref.eventId))].map((eventId) =>
                    transaction.get(this.db.collection(this.table).doc(eventId))
                )
            );
            const results: Result[] = [];
            for (const snap of snaps) {
                const rewritten = rewriteReviews(
                    (snap.data()?.decisionReviews ?? {}) as StoredReviews,
                    refs.filter((ref) => ref.eventId === snap.id),
                    change
                );
                if (rewritten.results.length > 0) {
                    results.push(...rewritten.results);
                    transaction.update(snap.ref, {
                        decisionReviews: rewritten.reviews,
                        updatedAt: now,
                    });
                }
            }
            return results;
        });
    }

    /**
     * Marks the pending changes among `refs` as applied and returns the ones taken, so two
     * applications of the same cycle cannot send a card back twice.
     */
    async claimDecisionChanges(
        refs: DecisionRef[],
        now: Date
    ): Promise<ClaimedChange[]> {
        return await this.rewriteDecisionReviews(refs, now, (review, ref) =>
            review.verdict === "change" && review.appliedAt == null
                ? {
                      stored: { ...review, appliedAt: now, applyCode: null },
                      result: {
                          ...ref,
                          answer: String(review.answer ?? ""),
                          by: toRunPerson(review.by) ?? {
                              userId: "",
                              login: "",
                          },
                          at: normalizeFirestoreInstant(review.at),
                      },
                  }
                : null
        );
    }

    /** Puts claimed changes back to pending, keeping the code that kept them from applying. */
    async releaseDecisionChanges(
        refs: DecisionRef[],
        code: string,
        now: Date
    ): Promise<void> {
        await this.rewriteDecisionReviews(refs, now, (review) => ({
            stored: { ...review, appliedAt: null, applyCode: code },
            result: null,
        }));
    }
}

export const cardEventRepository = new CardEventRepository();
