import { canTriggerStages, isArtifactImageType } from "@repo/kanban-contract";
import type { CardEventDTO } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { withArtifactPreviews } from "@/(shared)/lib/card-artifact-image";
import { personAuthor } from "@/(shared)/lib/card-events";
import { parseRequestJson } from "@/(shared)/lib/parse-request-json";
import { resolveUploadedAttachments } from "@/(shared)/lib/uploaded-attachments";
import {
    type CardEventAttachment,
    toCardEventView,
} from "@/(shared)/mappers/card-event.mapper";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { cardEventRepository } from "@/(shared)/repositories/card-event.repository";
import { parseCreateCardComment } from "@/(shared)/validation/card-event.schema";
import { requireBoardApi } from "@/app/(guards)/board";

type CardRouteParams = { id: string; slug: string };

const errorResponse = (code: string, status: number) =>
    Response.json({ error: { code } }, { status });

/**
 * A published comment is filed under the stage the card is in. With `liveRunId` it is also
 * offered to that run's session. Only someone who can trigger a stage may do that or attach
 * pictures.
 */
export const POST = requireBoardApi<CardRouteParams>(
    "comment",
    async (req, ctx) => {
        const body = await parseRequestJson(req);
        if (!body.ok) {
            return body.response;
        }
        const parsed = parseCreateCardComment(body.value);
        if (!parsed.ok) {
            return parsed.response;
        }
        const { markdown, attachments: links, liveRunId } = parsed.value;
        const needsTrigger = links.length > 0 || liveRunId !== undefined;
        if (needsTrigger && !canTriggerStages(ctx.member.effectiveRole)) {
            return errorResponse(
                "BOARD_ROLE_INSUFFICIENT",
                HTTP_STATUS.FORBIDDEN
            );
        }
        const card = await cardRepository.findBySlug(
            ctx.board.id,
            ctx.params.slug
        );
        if (!card) {
            return errorResponse("CARD_NOT_FOUND", HTTP_STATUS.NOT_FOUND);
        }
        const pictures = await resolveUploadedAttachments(
            links,
            ctx.profile.id,
            {
                accepts: isArtifactImageType,
                invalidCode: "CARD_COMMENT_ATTACHMENT_INVALID",
            }
        );
        if (!pictures.ok) {
            return errorResponse(pictures.code, pictures.status);
        }
        const author = personAuthor(ctx.profile);
        const attachments = pictures.value as CardEventAttachment[];
        let event: CardEventDTO | null;
        if (liveRunId !== undefined) {
            const sent = await cardEventRepository.appendLiveComment({
                card,
                author,
                markdown,
                attachments,
                runId: liveRunId,
                now: new Date(),
            });
            if (!sent.ok) {
                return errorResponse(
                    sent.code,
                    sent.code === "CARD_COMMENT_ATTACHMENT_INVALID"
                        ? HTTP_STATUS.UNPROCESSABLE_ENTITY
                        : HTTP_STATUS.CONFLICT
                );
            }
            event = sent.event;
        } else if (attachments.length === 0) {
            event = await cardEventRepository.appendComment(
                card,
                author,
                markdown
            );
        } else {
            event = await cardEventRepository.appendCommentWithAttachments(
                card,
                author,
                { markdown, attachments }
            );
        }
        if (!event) {
            return errorResponse(
                "CARD_COMMENT_ATTACHMENT_INVALID",
                HTTP_STATUS.UNPROCESSABLE_ENTITY
            );
        }
        const [presented] = await withArtifactPreviews([event]);
        return Response.json(
            { data: toCardEventView(presented, ctx.profile.id) },
            { status: HTTP_STATUS.CREATED }
        );
    }
);
