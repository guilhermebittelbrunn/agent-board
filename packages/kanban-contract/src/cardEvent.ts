import { z } from "zod";
import {
    MAX_INFRA_PENDING,
    MAX_MARKDOWN,
    MAX_STAGE_SUGGESTIONS,
    type Question,
} from "./agentContract";
import type { CardState } from "./cardState";
import type { RunTrigger } from "./run";

export const CARD_EVENT_TYPES = [
    "update",
    "question",
    "answer",
    "artifact",
    "report",
    "comment",
    "action",
    "discarded",
    "reopened",
] as const;
export type CardEventType = (typeof CARD_EVENT_TYPES)[number];

export const CARD_ACTIONS = [
    "move",
    "trigger",
    "rerun",
    "continue_stage",
    "approve_stage",
    "stop",
    "approve_spec",
    "discard_spec",
    "spec_split",
    "infra_pending_done",
    "infra_pending_reopened",
    "suggestion_drafted",
    "suggestion_dismissed",
] as const;
export type CardAction = (typeof CARD_ACTIONS)[number];

/** Only a person's own start of a stage is an action; starts the board makes on its own are not. */
export function cardActionFromTrigger(trigger: RunTrigger): CardAction | null {
    switch (trigger) {
        case "drag":
            return "trigger";
        case "rerun":
            return "rerun";
        case "approve":
            return "approve_stage";
        case "continue":
            return "continue_stage";
        default:
            return null;
    }
}

/** `login` is stored with the event so it stays readable after the person leaves the board. */
export type CardEventAuthor =
    | { kind: "agent"; name: string }
    | { kind: "person"; userId: string; login: string };

/** The questions of a stage still waiting for an answer, kept on the card itself. */
export type CardPendingAsk = {
    eventId: string;
    stageKey: string;
    count: number;
};

export const MAX_ANSWER_TEXT = 2000;
const MAX_QUESTIONS = 4;
const MAX_EVENT_ID = 128;

export const answerSchema = z.discriminatedUnion("kind", [
    z.object({
        kind: z.literal("option"),
        option: z
            .number()
            .int()
            .min(0)
            .max(MAX_QUESTIONS - 1),
    }),
    z.object({
        kind: z.literal("text"),
        text: z.string().trim().min(1).max(MAX_ANSWER_TEXT),
    }),
]);
export type Answer = z.infer<typeof answerSchema>;

export const answerQuestionsInputSchema = z.object({
    questionEventId: z.string().min(1).max(MAX_EVENT_ID),
    answers: z.array(answerSchema).min(1).max(MAX_QUESTIONS),
});
export type AnswerQuestionsInput = z.infer<typeof answerQuestionsInputSchema>;

export const markInfraPendingInputSchema = z.object({
    eventId: z.string().min(1).max(MAX_EVENT_ID),
    index: z
        .number()
        .int()
        .min(0)
        .max(MAX_INFRA_PENDING - 1),
    done: z.boolean(),
});
export type MarkInfraPendingInput = z.infer<typeof markInfraPendingInputSchema>;

export const SUGGESTION_STATUSES = ["drafted", "dismissed"] as const;
export type SuggestionStatus = (typeof SUGGESTION_STATUSES)[number];

export const suggestionTargetSchema = z.object({
    eventId: z.string().min(1).max(MAX_EVENT_ID),
    index: z
        .number()
        .int()
        .min(0)
        .max(MAX_STAGE_SUGGESTIONS - 1),
});
export type SuggestionTargetInput = z.infer<typeof suggestionTargetSchema>;

export const cardCommentInputSchema = z.object({
    markdown: z.string().trim().min(1).max(MAX_MARKDOWN),
});
export type CardCommentInput = z.infer<typeof cardCommentInputSchema>;

/** `liveRunId` names the run the person is looking at; the comment is offered to that session only. */
export const cardCommentCreateSchema = cardCommentInputSchema.extend({
    liveRunId: z.string().trim().min(1).max(MAX_EVENT_ID).optional(),
});
export type CardCommentCreateInput = z.infer<typeof cardCommentCreateSchema>;

export const COMMENT_DELIVERY_STATUSES = [
    "pending",
    "delivered",
    "undelivered",
] as const;
export type CommentDeliveryStatus = (typeof COMMENT_DELIVERY_STATUSES)[number];

/** Where a comment sent to a running session ended up; a comment only published has none. */
export type CommentDelivery = {
    runId: string;
    status: CommentDeliveryStatus;
    deliveredAt: string | null;
};

/** What a person asks of the run they start; empty after trimming means no request. */
export const stageFeedbackSchema = z.string().trim().max(MAX_MARKDOWN);

export type ResolvedAnswerChoice =
    | { kind: "option"; option: number; label: string }
    | { kind: "text"; text: string };

/** The label of the chosen option is copied, so the answer reads the same wherever it is shown later. */
export type ResolvedAnswer = {
    question: string;
    header: string;
    choice: ResolvedAnswerChoice;
};

export function resolveAnswers(
    questions: Question[],
    answers: Answer[]
): { ok: true; answers: ResolvedAnswer[] } | { ok: false } {
    if (questions.length === 0 || answers.length !== questions.length) {
        return { ok: false };
    }
    const resolved: ResolvedAnswer[] = [];
    for (const [index, question] of questions.entries()) {
        const answer = answers[index];
        if (answer === undefined) {
            return { ok: false };
        }
        if (answer.kind === "text") {
            resolved.push({
                question: question.question,
                header: question.header,
                choice: { kind: "text", text: answer.text },
            });
            continue;
        }
        const option = question.options[answer.option];
        if (option === undefined) {
            return { ok: false };
        }
        resolved.push({
            question: question.question,
            header: question.header,
            choice: {
                kind: "option",
                option: answer.option,
                label: option.label,
            },
        });
    }
    return { ok: true, answers: resolved };
}

/**
 * The state a person sees: a card with unanswered questions waits for them even before the
 * orchestrator records `waiting_input`, and answering clears it without touching `state`.
 */
export function displayCardState(card: {
    state: CardState;
    pendingAsk: CardPendingAsk | null;
}): CardState {
    return card.pendingAsk === null ? card.state : "waiting_input";
}
