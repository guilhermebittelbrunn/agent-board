import {
    type ArtifactImageType,
    CARD_ACTIONS,
    CARD_EVENT_TYPES,
    CARD_LANES,
    CARD_REOPEN_TARGETS,
    type CardAction,
    type CardEventAuthor,
    type CardEventType,
    type CardLane,
    type CardReopenTarget,
    COMMENT_DELIVERY_STATUSES,
    type CommentDelivery,
    type CommentDeliveryStatus,
    DECISION_VERDICTS,
    type DecisionVerdict,
    isArtifactImageType,
    MAX_INFRA_PENDING,
    MAX_STAGE_DECISIONS,
    MAX_STAGE_SUGGESTIONS,
    type Question,
    type ResolvedAnswer,
    type RunModelChoice,
    type RunPerson,
    STAGE_OUTCOMES,
    type StageDecision,
    type StageOutcome,
    type StageSuggestion,
    type StageVerificationReport,
    SUGGESTION_STATUSES,
    type SuggestionStatus,
    stageDecisionSchema,
    stageSuggestionSchema,
    stageVerificationReportSchema,
    type UnpushedWork,
    unpushedWorkSchema,
} from "@repo/kanban-contract";
import type {
    CardArtifactDTO,
    CardEventDTO,
    CardEventViewDTO,
    CommentAttachmentDTO,
    CycleDecisionReviewDTO,
    InfraPendingDoneDTO,
    SuggestionStateDTO,
} from "@repo/sdk/src/types";
import type { AllOptional } from "@repo/shared/utils";
import { normalizeFirestoreInstant } from "@repo/shared/utils";
import Mapper from "./Mapper";
import { modelChoiceOrNull, toRunPerson } from "./run.mapper";

export const CARD_EVENT_TABLE = "cardEvent";

export type CardEventFirestoreRow = Record<string, unknown> & { id: string };

/** Events written before images existed carry no `kind` and read back as `file`. */
export type CardArtifactDocument =
    | { kind: "file"; path: string; commitSha: string; summary: string | null }
    | { kind: "image"; contentType: ArtifactImageType; label: string | null };

/** A person's review of one decision of a report, kept on the report itself. */
export type DecisionReviewDocument = {
    verdict: DecisionVerdict;
    answer: string | null;
    by: RunPerson;
    at: Date;
    appliedAt: Date | null;
    applyCode: string | null;
};

/** Who marked one infrastructure item of a report as done, kept on the report itself. */
export type InfraPendingDoneDocument = { by: RunPerson; at: Date };

/** What a person chose for one suggestion of a report, kept on the report itself. */
export type SuggestionStateDocument = {
    status: SuggestionStatus;
    by: RunPerson;
    at: Date;
    draftSlug: string | null;
};

export type CardEventAttachment = {
    id: string;
    name: string;
    contentType: ArtifactImageType;
    size: number;
};

/**
 * What a card event stores. Every field exists on every document, `null` where the type
 * does not use it, so a query never has to tell a missing field from an empty one.
 */
export type CardEventDocument = {
    /** Pictures of a comment; `attachmentIds` mirrors their ids so one can be looked up. */
    attachments?: CardEventAttachment[] | null;
    attachmentIds?: string[] | null;
    attachmentsExpiredAt?: Date | null;
    boardId: string;
    cardId: string;
    stageKey: string | null;
    lane: CardLane;
    type: CardEventType;
    author: CardEventAuthor;
    markdown: string | null;
    questions: Question[] | null;
    answers: ResolvedAnswer[] | null;
    questionEventId: string | null;
    answeredByEventId: string | null;
    artifact: CardArtifactDocument | null;
    outcome: StageOutcome | null;
    unpushedWork: UnpushedWork | null;
    decisions: StageDecision[] | null;
    infraPending: string[] | null;
    infraPendingDone: Record<string, InfraPendingDoneDocument> | null;
    decisionReviews: Record<string, DecisionReviewDocument> | null;
    suggestions: StageSuggestion[] | null;
    suggestionStates: Record<string, SuggestionStateDocument> | null;
    /** On a suggestion action: which suggestion it was and the draft it became. */
    suggestion: { title: string; draftSlug: string | null } | null;
    /** On a report of a stage with `verify`: what the runner measured, or why it did not. */
    verification: StageVerificationReport | null;
    runId: string | null;
    /** Copied from the run, so a cycle reads its activity in one query. */
    cycleId: string | null;
    editedAt: Date | null;
    /** On a comment sent to a running session: where it ended up. */
    delivery: {
        runId: string;
        status: CommentDeliveryStatus;
        deliveredAt: Date | null;
    } | null;
    action: CardAction | null;
    /** The executor a person asked for when triggering; `null` in automatic mode and on every other event. */
    requestedExecutor: "local" | "cloud" | null;
    /** The model and effort a person picked when triggering, when they differ from the stage; `null` otherwise. */
    modelOverride: RunModelChoice | null;
    /** On `discarded`: why the card was discarded; `null` on every other event. */
    reason: string | null;
    /** On `discarded`: the record stage the discard went through, `null` without one. */
    via: string | null;
    /** On `reopened`: where the card went back to. */
    target: CardReopenTarget | null;
    /** Set only on person actions, which the store expires; the field is absent from the DTO. */
    expiresAt: Date | null;
};

/** The fields a write sets for one type; the rest are filled with `null`. */
export type CardEventWrite = Pick<
    CardEventDocument,
    "boardId" | "cardId" | "stageKey" | "lane" | "type" | "author"
> &
    Partial<
        Pick<
            CardEventDocument,
            | "markdown"
            | "attachments"
            | "questions"
            | "answers"
            | "questionEventId"
            | "artifact"
            | "outcome"
            | "unpushedWork"
            | "decisions"
            | "infraPending"
            | "suggestions"
            | "suggestion"
            | "verification"
            | "runId"
            | "cycleId"
            | "delivery"
            | "action"
            | "requestedExecutor"
            | "modelOverride"
            | "reason"
            | "via"
            | "target"
            | "expiresAt"
        >
    >;

const discardFieldsOf = (
    write: Pick<CardEventWrite, "reason" | "via" | "target">
) => ({
    reason: write.reason ?? null,
    via: write.via ?? null,
    target: write.target ?? null,
});

const reportFieldsOf = (
    write: Pick<
        CardEventWrite,
        "outcome" | "unpushedWork" | "decisions" | "infraPending"
    >
) => ({
    outcome: write.outcome ?? null,
    unpushedWork: write.unpushedWork ?? null,
    decisions: write.decisions ?? null,
    infraPending: write.infraPending ?? null,
    infraPendingDone: null,
    decisionReviews: null,
});

const suggestionFieldsOf = (
    write: Pick<CardEventWrite, "suggestions" | "suggestion">
) => ({
    suggestions: write.suggestions ?? null,
    suggestionStates: null,
    suggestion: write.suggestion ?? null,
});

/** The object path stays off the document: it is derived from the author, the id and the type. */
const attachmentFieldsOf = (items: CardEventAttachment[] | null | undefined) =>
    items?.length
        ? {
              attachments: items.map(({ id, name, contentType, size }) => ({
                  id,
                  name,
                  contentType,
                  size,
              })),
              attachmentIds: items.map((item) => item.id),
              attachmentsExpiredAt: null,
          }
        : {
              attachments: null,
              attachmentIds: null,
              attachmentsExpiredAt: null,
          };

export function cardEventDocument(write: CardEventWrite): CardEventDocument {
    return {
        boardId: write.boardId,
        cardId: write.cardId,
        stageKey: write.stageKey,
        lane: write.lane,
        type: write.type,
        author: write.author,
        markdown: write.markdown ?? null,
        questions: write.questions ?? null,
        answers: write.answers ?? null,
        questionEventId: write.questionEventId ?? null,
        answeredByEventId: null,
        artifact: write.artifact ?? null,
        ...reportFieldsOf(write),
        ...suggestionFieldsOf(write),
        verification: write.verification ?? null,
        runId: write.runId ?? null,
        cycleId: write.cycleId ?? null,
        editedAt: null,
        delivery: write.delivery ?? null,
        action: write.action ?? null,
        requestedExecutor: write.requestedExecutor ?? null,
        modelOverride: write.modelOverride ?? null,
        ...discardFieldsOf(write),
        expiresAt: write.expiresAt ?? null,
        ...attachmentFieldsOf(write.attachments),
    };
}

const asRecord = (value: unknown): Record<string, unknown> =>
    value !== null && typeof value === "object"
        ? (value as Record<string, unknown>)
        : {};

const text = (value: unknown): string =>
    typeof value === "string" ? value : "";

const textOrNull = (value: unknown): string | null =>
    typeof value === "string" && value.length > 0 ? value : null;

const asLane = (value: unknown): CardLane =>
    CARD_LANES.includes(value as CardLane) ? (value as CardLane) : "tasks";

const asType = (value: unknown): CardEventType =>
    CARD_EVENT_TYPES.includes(value as CardEventType)
        ? (value as CardEventType)
        : "update";

const asAction = (value: unknown): CardAction =>
    CARD_ACTIONS.includes(value as CardAction) ? (value as CardAction) : "move";

const asRequestedExecutor = (value: unknown): "local" | "cloud" | null =>
    value === "local" || value === "cloud" ? value : null;

const asOutcome = (value: unknown): StageOutcome =>
    STAGE_OUTCOMES.includes(value as StageOutcome)
        ? (value as StageOutcome)
        : "failed";

const asList = <T>(value: unknown): T[] =>
    Array.isArray(value) ? (value as T[]) : [];

const asAttachments = (
    value: unknown,
    expiredAt: string | null
): CommentAttachmentDTO[] =>
    asList<unknown>(value).flatMap((item) => {
        const { id, name, contentType, size } = asRecord(item);
        return typeof id === "string" &&
            typeof contentType === "string" &&
            isArtifactImageType(contentType)
            ? [
                  {
                      id,
                      name: text(name),
                      contentType,
                      size: Number(size) || 0,
                      previewUrl: null,
                      expiredAt,
                  },
              ]
            : [];
    });

/** Stored decisions are read back through the contract schema, so a bad one is dropped. */
const asDecisions = (value: unknown): StageDecision[] =>
    asList<unknown>(value).flatMap((item) => {
        const parsed = stageDecisionSchema.safeParse(item);
        return parsed.success ? [parsed.data] : [];
    });

const asInfraPending = (value: unknown): string[] =>
    asList<unknown>(value)
        .filter(
            (item): item is string => typeof item === "string" && item !== ""
        )
        .slice(0, MAX_INFRA_PENDING);

/** Stored suggestions are read back through the contract schema, so a bad one is dropped. */
const asSuggestions = (value: unknown): StageSuggestion[] =>
    asList<unknown>(value)
        .flatMap((item) => {
            const parsed = stageSuggestionSchema.safeParse(item);
            return parsed.success ? [parsed.data] : [];
        })
        .slice(0, MAX_STAGE_SUGGESTIONS);

const asUnpushedWork = (value: unknown): UnpushedWork | null => {
    const parsed = unpushedWorkSchema.safeParse(value);
    return parsed.success ? parsed.data : null;
};

function asActionSuggestion(
    value: unknown
): { title: string; draftSlug: string | null } | null {
    const suggestion = asRecord(value);
    const title = textOrNull(suggestion.title);
    return title === null
        ? null
        : { title, draftSlug: textOrNull(suggestion.draftSlug) };
}

const instantOrNull = (value: unknown): string | null =>
    value == null ? null : normalizeFirestoreInstant(value);

const asVerification = (value: unknown): StageVerificationReport | null => {
    const parsed = stageVerificationReportSchema.safeParse(value);
    return parsed.success ? parsed.data : null;
};

function toDecisionReview(value: unknown): CycleDecisionReviewDTO | null {
    const review = asRecord(value);
    if (!DECISION_VERDICTS.includes(review.verdict as DecisionVerdict)) {
        return null;
    }
    return {
        verdict: review.verdict as DecisionVerdict,
        answer: textOrNull(review.answer),
        byLogin: toRunPerson(review.by)?.login ?? "",
        at: normalizeFirestoreInstant(review.at),
        appliedAt: instantOrNull(review.appliedAt),
        applyCode: textOrNull(review.applyCode),
    };
}

/** Reviews are keyed by the decision's position; a key outside the report's range is dropped. */
function asDecisionReviews(
    value: unknown
): Record<number, CycleDecisionReviewDTO> {
    const reviews: Record<number, CycleDecisionReviewDTO> = {};
    for (const [key, item] of Object.entries(asRecord(value))) {
        const index = Number(key);
        const review = toDecisionReview(item);
        if (
            review !== null &&
            Number.isInteger(index) &&
            index >= 0 &&
            index < MAX_STAGE_DECISIONS
        ) {
            reviews[index] = review;
        }
    }
    return reviews;
}

/** Marks are keyed by the item's position; a key past the contract's item limit or without a person and a time is dropped. */
function asInfraPendingDone(
    value: unknown
): Record<number, InfraPendingDoneDTO> {
    const marks: Record<number, InfraPendingDoneDTO> = {};
    for (const [key, item] of Object.entries(asRecord(value))) {
        const index = Number(key);
        const mark = asRecord(item);
        const by = toRunPerson(mark.by);
        if (
            by !== null &&
            mark.at != null &&
            Number.isInteger(index) &&
            index >= 0 &&
            index < MAX_INFRA_PENDING
        ) {
            marks[index] = {
                byLogin: by.login,
                at: normalizeFirestoreInstant(mark.at),
            };
        }
    }
    return marks;
}

/** Choices are keyed by the suggestion's position; a key past the contract's limit, an unknown status or a missing person or time is dropped. */
function asSuggestionStates(
    value: unknown
): Record<number, SuggestionStateDTO> {
    const states: Record<number, SuggestionStateDTO> = {};
    for (const [key, item] of Object.entries(asRecord(value))) {
        const index = Number(key);
        const state = asRecord(item);
        const by = toRunPerson(state.by);
        if (
            by !== null &&
            state.at != null &&
            SUGGESTION_STATUSES.includes(state.status as SuggestionStatus) &&
            Number.isInteger(index) &&
            index >= 0 &&
            index < MAX_STAGE_SUGGESTIONS
        ) {
            states[index] = {
                status: state.status as SuggestionStatus,
                byLogin: by.login,
                at: normalizeFirestoreInstant(state.at),
                draftSlug: textOrNull(state.draftSlug),
            };
        }
    }
    return states;
}

function toDelivery(value: unknown): CommentDelivery | null {
    const delivery = asRecord(value);
    const runId = textOrNull(delivery.runId);
    const status = delivery.status as CommentDeliveryStatus;
    return runId === null || !COMMENT_DELIVERY_STATUSES.includes(status)
        ? null
        : { runId, status, deliveredAt: instantOrNull(delivery.deliveredAt) };
}

function toArtifact(value: unknown): CardArtifactDTO {
    const artifact = asRecord(value);
    if (artifact.kind === "image") {
        return {
            kind: "image",
            contentType: isArtifactImageType(artifact.contentType)
                ? artifact.contentType
                : "image/png",
            label: textOrNull(artifact.label),
            previewUrl: null,
            expiredAt: instantOrNull(artifact.expiredAt),
        };
    }
    return {
        kind: "file",
        path: text(artifact.path),
        commitSha: text(artifact.commitSha),
        summary: textOrNull(artifact.summary),
    };
}

function toAuthor(value: unknown): CardEventAuthor {
    const author = asRecord(value);
    if (author.kind === "person") {
        return {
            kind: "person",
            userId: text(author.userId),
            login: text(author.login),
        };
    }
    return { kind: "agent", name: text(author.name) };
}

type EventBase = Pick<
    CardEventDTO,
    | "id"
    | "boardId"
    | "cardId"
    | "stageKey"
    | "lane"
    | "author"
    | "runId"
    | "createdAt"
    | "updatedAt"
>;

function toDiscardEvent(
    base: EventBase,
    row: CardEventFirestoreRow
): Extract<CardEventDTO, { type: "discarded" | "reopened" }> {
    if (row.type === "discarded") {
        return {
            ...base,
            type: "discarded",
            reason: text(row.reason),
            via: textOrNull(row.via),
        };
    }
    return {
        ...base,
        type: "reopened",
        target: CARD_REOPEN_TARGETS.includes(row.target as CardReopenTarget)
            ? (row.target as CardReopenTarget)
            : "tasks",
    };
}

class CardEventMapper extends Mapper<CardEventFirestoreRow, CardEventDTO> {
    toDTO(row: CardEventFirestoreRow): CardEventDTO {
        const base = {
            id: row.id,
            boardId: text(row.boardId),
            cardId: text(row.cardId),
            stageKey: textOrNull(row.stageKey),
            lane: asLane(row.lane),
            author: toAuthor(row.author),
            runId: textOrNull(row.runId),
            createdAt: normalizeFirestoreInstant(row.createdAt),
            updatedAt: normalizeFirestoreInstant(row.updatedAt),
        };

        switch (asType(row.type)) {
            case "question":
                return {
                    ...base,
                    type: "question",
                    questions: asList<Question>(row.questions),
                    answeredByEventId: textOrNull(row.answeredByEventId),
                };
            case "answer":
                return {
                    ...base,
                    type: "answer",
                    questionEventId: text(row.questionEventId),
                    answers: asList<ResolvedAnswer>(row.answers),
                };
            case "artifact":
                return {
                    ...base,
                    type: "artifact",
                    artifact: toArtifact(row.artifact),
                };
            case "report":
                return {
                    ...base,
                    type: "report",
                    markdown: text(row.markdown),
                    outcome: asOutcome(row.outcome),
                    unpushedWork: asUnpushedWork(row.unpushedWork),
                    decisions: asDecisions(row.decisions),
                    infraPending: asInfraPending(row.infraPending),
                    infraPendingDone: asInfraPendingDone(row.infraPendingDone),
                    decisionReviews: asDecisionReviews(row.decisionReviews),
                    suggestions: asSuggestions(row.suggestions),
                    suggestionStates: asSuggestionStates(row.suggestionStates),
                    verification: asVerification(row.verification),
                };
            case "comment":
                return {
                    ...base,
                    type: "comment",
                    markdown: text(row.markdown),
                    editedAt:
                        row.editedAt == null
                            ? null
                            : normalizeFirestoreInstant(row.editedAt),
                    attachments: asAttachments(
                        row.attachments,
                        instantOrNull(row.attachmentsExpiredAt)
                    ),
                    delivery: toDelivery(row.delivery),
                };
            case "action":
                return {
                    ...base,
                    type: "action",
                    action: asAction(row.action),
                    requestedExecutor: asRequestedExecutor(
                        row.requestedExecutor
                    ),
                    modelOverride: modelChoiceOrNull(row.modelOverride),
                    infraPendingText:
                        asInfraPending(row.infraPending)[0] ?? null,
                    suggestion: asActionSuggestion(row.suggestion),
                };
            case "discarded":
            case "reopened":
                return toDiscardEvent(base, row);
            default:
                return {
                    ...base,
                    type: "update",
                    markdown: text(row.markdown),
                };
        }
    }

    toPersistence(
        input: AllOptional<CardEventDTO> | Record<string, unknown>
    ): AllOptional<Record<string, unknown>> {
        const { id: _id, ...rest } = input as Record<string, unknown>;
        return rest as AllOptional<Record<string, unknown>>;
    }
}

export const cardEventMapper = new CardEventMapper();

/**
 * Only the author of a comment may edit or delete it; agent events, the request that started a
 * run and a comment a session is waiting for or took are never editable, so the run's record
 * stays what the agent received.
 */
export function isOwnComment(event: CardEventDTO, userId: string): boolean {
    return (
        event.type === "comment" &&
        event.runId === null &&
        (event.delivery === null || event.delivery.status === "undelivered") &&
        event.author.kind === "person" &&
        event.author.userId === userId
    );
}

export const toCardEventView = (
    event: CardEventDTO,
    userId: string
): CardEventViewDTO => ({ ...event, isOwn: isOwnComment(event, userId) });
