import { canTriggerStages } from "@repo/kanban-contract";
import type { CardEventDTO } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { personAuthor } from "@/(shared)/lib/card-events";
import { parseRequestJson } from "@/(shared)/lib/parse-request-json";
import { toCardEventView } from "@/(shared)/mappers/card-event.mapper";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { cardEventRepository } from "@/(shared)/repositories/card-event.repository";
import { parseNewCardComment } from "@/(shared)/validation/card-event.schema";
import { requireBoardApi } from "@/app/(guards)/board";

type CardRouteParams = { id: string; slug: string };

const errorResponse = (code: string, status: number) =>
    Response.json({ error: { code } }, { status });

/**
 * A published comment is filed under the stage the card is in. With `liveRunId` it is also
 * offered to that run's session, which only someone who can trigger a stage may do.
 */
export const POST = requireBoardApi<CardRouteParams>(
    "comment",
    async (req, ctx) => {
        const body = await parseRequestJson(req);
        if (!body.ok) {
            return body.response;
        }
        const parsed = parseNewCardComment(body.value);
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
        const { markdown, liveRunId } = parsed.value;
        const author = personAuthor(ctx.profile);
        let event: CardEventDTO;
        if (liveRunId === undefined) {
            event = await cardEventRepository.appendComment(
                card,
                author,
                markdown
            );
        } else {
            if (!canTriggerStages(ctx.member.effectiveRole)) {
                return errorResponse(
                    "BOARD_ROLE_INSUFFICIENT",
                    HTTP_STATUS.FORBIDDEN
                );
            }
            const sent = await cardEventRepository.appendLiveComment({
                card,
                author,
                markdown,
                runId: liveRunId,
                now: new Date(),
            });
            if (!sent.ok) {
                return errorResponse(sent.code, HTTP_STATUS.CONFLICT);
            }
            event = sent.event;
        }
        return Response.json(
            { data: toCardEventView(event, ctx.profile.id) },
            { status: HTTP_STATUS.CREATED }
        );
    }
);
