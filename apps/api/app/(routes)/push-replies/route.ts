import type { PushReplyDTO } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import {
    ANSWER_REFUSAL_STATUS,
    answerCardQuestions,
} from "@/(shared)/lib/answer-card-questions";
import { resolveBoardAccess } from "@/(shared)/lib/board-access";
import { withFirestoreQuota } from "@/(shared)/lib/firestore-quota";
import { parseRequestJson } from "@/(shared)/lib/parse-request-json";
import { parsePushReplyToken } from "@/(shared)/lib/push-reply/push-reply-token-format";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import {
    type PushReplyTokenRefusal,
    pushReplyTokenRepository,
} from "@/(shared)/repositories/push-reply-token.repository";
import { userRepository } from "@/(shared)/repositories/user.repository";
import { parseAcceptPushReply } from "@/(shared)/validation/push-reply.schema";

const TOKEN_REFUSAL_STATUS: Record<PushReplyTokenRefusal, number> = {
    PUSH_REPLY_TOKEN_INVALID: HTTP_STATUS.UNAUTHORIZED,
    PUSH_REPLY_TOKEN_EXPIRED: HTTP_STATUS.UNAUTHORIZED,
    PUSH_REPLY_TOKEN_USED: HTTP_STATUS.CONFLICT,
};

const refuse = (code: string, status: number): Response =>
    Response.json({ error: { code } }, { status });

/**
 * Answers a card's single question with the option the agent recommended, for whoever got
 * the push. The service worker has no session, so the one-use token is the credential; the
 * person's current role on the board is checked after it is spent.
 */
export const POST = withFirestoreQuota(async (req: Request) => {
    const body = await parseRequestJson(req);
    if (!body.ok) {
        return body.response;
    }
    const parsed = parseAcceptPushReply(body.value);
    if (!parsed.ok) {
        return parsed.response;
    }

    const token = parsePushReplyToken(parsed.value.token);
    if (token === null) {
        return refuse(
            "PUSH_REPLY_TOKEN_INVALID",
            TOKEN_REFUSAL_STATUS.PUSH_REPLY_TOKEN_INVALID
        );
    }
    const consumed = await pushReplyTokenRepository.consume(token, new Date());
    if (!consumed.ok) {
        return refuse(consumed.code, TOKEN_REFUSAL_STATUS[consumed.code]);
    }
    const { record } = consumed;

    const profile = await userRepository.findById(record.userId);
    if (!profile) {
        return refuse(
            "PUSH_REPLY_TOKEN_INVALID",
            TOKEN_REFUSAL_STATUS.PUSH_REPLY_TOKEN_INVALID
        );
    }
    const access = await resolveBoardAccess({
        boardId: record.boardId,
        profile,
        capability: "answer",
    });
    if (!access.ok) {
        return access.response;
    }
    const card = await cardRepository.findById(record.cardId);
    if (!card || card.boardId !== access.board.id) {
        return refuse("CARD_NOT_FOUND", HTTP_STATUS.NOT_FOUND);
    }

    const answered = await answerCardQuestions({
        board: access.board,
        card,
        profile,
        login: access.member.login,
        questionEventId: record.questionEventId,
        answers: [{ kind: "option", option: record.option }],
    });
    if (!answered.ok) {
        return refuse(answered.code, ANSWER_REFUSAL_STATUS[answered.code]);
    }

    const data: PushReplyDTO = {
        boardId: access.board.id,
        cardSlug: card.slug,
    };
    return Response.json({ data });
});
