import type { Answer } from "@repo/kanban-contract";
import type { UserDTO } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { logEvent } from "@repo/shared/utils/helpers/log";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";
import {
    type AnswerQuestionsResult,
    cardEventRepository,
} from "@/(shared)/repositories/card-event.repository";
import { type AnswerRefusal, personAuthor } from "./card-events";
import { type Board, resumeAfterAnswer } from "./orchestrator/orchestrator";

export const ANSWER_REFUSAL_STATUS: Record<AnswerRefusal, number> = {
    CARD_NOT_FOUND: HTTP_STATUS.NOT_FOUND,
    CARD_QUESTIONS_NOT_PENDING: HTTP_STATUS.CONFLICT,
    CARD_ANSWERS_MISMATCH: HTTP_STATUS.UNPROCESSABLE_ENTITY,
};

/**
 * Closes the card's pending questions in the person's name, then runs the stage again with
 * the answers. The answer is already stored when the rerun is attempted, so a rerun that
 * fails never turns it into a refusal: the card offers "run again" instead.
 */
export async function answerCardQuestions(input: {
    board: Board;
    card: Pick<CardRecord, "id" | "slug">;
    profile: UserDTO;
    login: string;
    questionEventId: string;
    answers: Answer[];
}): Promise<AnswerQuestionsResult> {
    const result = await cardEventRepository.answer({
        cardId: input.card.id,
        questionEventId: input.questionEventId,
        author: personAuthor(input.profile),
        answers: input.answers,
    });
    if (!result.ok) {
        return result;
    }
    try {
        await resumeAfterAnswer({
            board: input.board,
            slug: input.card.slug,
            by: { userId: input.profile.id, login: input.login },
        });
    } catch (error) {
        logEvent("orchestrator", "resume_after_answer_failed", {
            boardId: input.board.id,
            name: error instanceof Error ? error.name : "unknown",
        });
    }
    return result;
}
