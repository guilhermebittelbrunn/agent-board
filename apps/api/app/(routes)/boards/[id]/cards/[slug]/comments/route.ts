import { canTriggerStages, isArtifactImageType } from "@repo/kanban-contract";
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

/** The comment is filed under the stage the card is in when it is written. */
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
        const { markdown, attachments: links } = parsed.value;
        if (links.length > 0 && !canTriggerStages(ctx.member.effectiveRole)) {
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
        const event =
            pictures.value.length === 0
                ? await cardEventRepository.appendComment(
                      card,
                      author,
                      markdown
                  )
                : await cardEventRepository.appendCommentWithAttachments(
                      card,
                      author,
                      {
                          markdown,
                          attachments: pictures.value as CardEventAttachment[],
                      }
                  );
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
