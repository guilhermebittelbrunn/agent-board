import type { Question } from "./agentContract";
import type { CardPendingAsk } from "./cardEvent";
import type { CardState } from "./cardState";

export const ACCEPT_RECOMMENDATION_ACTION = "accept-recommendation";

const MS_PER_HOUR = 3_600_000;
export const PUSH_REPLY_TTL_MS = 24 * MS_PER_HOUR;

/** Outside a cycle, with exactly one open question: anything else opens the card. */
export function canReplyFromNotification(card: {
    state: CardState;
    cycleId: string | null;
    pendingAsk: Pick<CardPendingAsk, "count"> | null;
}): boolean {
    return (
        card.state === "waiting_input" &&
        card.cycleId === null &&
        card.pendingAsk?.count === 1
    );
}

export type RecommendedReply = {
    option: number;
    label: string;
    question: string;
};

export function recommendedReplyOf(
    questions: Question[]
): RecommendedReply | null {
    if (questions.length !== 1) {
        return null;
    }
    const [question] = questions;
    if (question.recommended === undefined) {
        return null;
    }
    const option = question.options[question.recommended];
    return option
        ? {
              option: question.recommended,
              label: option.label,
              question: question.question,
          }
        : null;
}
