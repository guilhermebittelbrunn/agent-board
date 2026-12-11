import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { recordCardAction } from "@/(shared)/lib/activity-log";
import { parseRequestJson } from "@/(shared)/lib/parse-request-json";
import { toCardEventView } from "@/(shared)/mappers/card-event.mapper";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { cardEventRepository } from "@/(shared)/repositories/card-event.repository";
import { parseMarkInfraPending } from "@/(shared)/validation/card-event.schema";
import { requireBoardApi } from "@/app/(guards)/board";

type CardRouteParams = { id: string; slug: string };

/** Marks one infrastructure item of a stage report as done, or opens it again. */
export const POST = requireBoardApi<CardRouteParams>(
    "trigger",
    async (req, ctx) => {
        const body = await parseRequestJson(req);
        if (!body.ok) {
            return body.response;
        }
        const parsed = parseMarkInfraPending(body.value);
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
                { status: HTTP_STATUS.NOT_FOUND }
            );
        }
        const result = await cardEventRepository.setInfraPendingDone({
            boardId: card.boardId,
            cardId: card.id,
            ...parsed.value,
            by: { userId: ctx.profile.id, login: ctx.member.login },
            at: new Date(),
        });
        if (!result.ok) {
            return Response.json(
                { error: { code: result.code } },
                { status: HTTP_STATUS.NOT_FOUND }
            );
        }
        if (result.changed) {
            await recordCardAction(
                ctx,
                card,
                parsed.value.done
                    ? "infra_pending_done"
                    : "infra_pending_reopened",
                { infraPendingText: result.text }
            );
        }
        return Response.json({
            data: toCardEventView(result.event, ctx.profile.id),
        });
    }
);
