import {
    ANSWER_REFUSAL_STATUS,
    answerCardQuestions,
} from "@/(shared)/lib/answer-card-questions";
import { presentCard } from "@/(shared)/lib/card-artifact-image";
import { parseRequestJson } from "@/(shared)/lib/parse-request-json";
import { toCardEventView } from "@/(shared)/mappers/card-event.mapper";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { parseAnswerQuestions } from "@/(shared)/validation/card-event.schema";
import { requireBoardApi } from "@/app/(guards)/board";

type CardRouteParams = { id: string; slug: string };

export const POST = requireBoardApi<CardRouteParams>(
    "answer",
    async (req, ctx) => {
        const body = await parseRequestJson(req);
        if (!body.ok) {
            return body.response;
        }
        const parsed = parseAnswerQuestions(body.value);
        if (!parsed.ok) {
            return parsed.response;
        }
        const card = await cardRepository.findBySlug(
            ctx.board.id,
            ctx.params.slug
        );
        if (!card) {
            return Response.json(
                { error: { code: "CARD_NOT_FOUND" } },
                { status: ANSWER_REFUSAL_STATUS.CARD_NOT_FOUND }
            );
        }
        const result = await answerCardQuestions({
            board: ctx.board,
            card,
            profile: ctx.profile,
            login: ctx.member.login,
            questionEventId: parsed.value.questionEventId,
            answers: parsed.value.answers,
        });
        if (!result.ok) {
            return Response.json(
                { error: { code: result.code } },
                { status: ANSWER_REFUSAL_STATUS[result.code] }
            );
        }
        const current = await cardRepository.findById(card.id);
        return Response.json({
            data: {
                event: toCardEventView(result.event, ctx.profile.id),
                card: await presentCard(current ?? result.card),
            },
        });
    }
);
