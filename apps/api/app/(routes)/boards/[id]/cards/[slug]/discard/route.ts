import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { presentCard } from "@/(shared)/lib/card-artifact-image";
import { discardCardByPerson } from "@/(shared)/lib/card-discard";
import { parseRequestJson } from "@/(shared)/lib/parse-request-json";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { parseDiscardCard } from "@/(shared)/validation/card.schema";
import { requireBoardApi } from "@/app/(guards)/board";

type CardRouteParams = { id: string; slug: string };

const errorResponse = (code: string, status: number) =>
    Response.json({ error: { code } }, { status });

/** Takes a card out of the flow, straight to Discarded or through the board's record stage. */
export const POST = requireBoardApi<CardRouteParams>(
    "trigger",
    async (req, ctx) => {
        const body = await parseRequestJson(req);
        if (!body.ok) {
            return body.response;
        }
        const parsed = parseDiscardCard(body.value);
        if (!parsed.ok) {
            return parsed.response;
        }
        const card = await cardRepository.findBySlug(
            ctx.board.id,
            ctx.params.slug
        );
        if (!card) {
            return errorResponse("CARD_NOT_FOUND", HTTP_STATUS.NOT_FOUND);
        }
        const result = await discardCardByPerson({
            board: ctx.board,
            card,
            reason: parsed.value.reason,
            by: { userId: ctx.profile.id, login: ctx.member.login },
            now: new Date(),
        });
        if (!result.ok) {
            return errorResponse(result.code, result.status);
        }
        return Response.json({ data: await presentCard(result.card) });
    }
);
