import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { recordCardAction } from "@/(shared)/lib/activity-log";
import { parseRequestJson } from "@/(shared)/lib/parse-request-json";
import { toCardEventView } from "@/(shared)/mappers/card-event.mapper";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { cardEventRepository } from "@/(shared)/repositories/card-event.repository";
import { parseSuggestionTarget } from "@/(shared)/validation/card-event.schema";
import { requireBoardApi } from "@/app/(guards)/board";

type CardRouteParams = { id: string; slug: string };

/**
 * Dismisses one suggestion of a stage report. Dismissing it again changes nothing; one
 * that already became a draft cannot be dismissed.
 */
export const POST = requireBoardApi<CardRouteParams>(
    "trigger",
    async (req, ctx) => {
        const body = await parseRequestJson(req);
        if (!body.ok) {
            return body.response;
        }
        const parsed = parseSuggestionTarget(body.value);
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
        const at = new Date();
        const result = await cardEventRepository.updateSuggestionState({
            boardId: card.boardId,
            cardId: card.id,
            ...parsed.value,
            at,
            plan: (current) => {
                if (current === null) {
                    return {
                        ok: true,
                        next: {
                            status: "dismissed",
                            by: {
                                userId: ctx.profile.id,
                                login: ctx.member.login,
                            },
                            at,
                            draftSlug: null,
                        },
                    };
                }
                return current.status === "dismissed"
                    ? { ok: true, unchanged: true }
                    : { ok: false, code: "CARD_SUGGESTION_ALREADY_DECIDED" };
            },
        });
        if (!result.ok) {
            return Response.json(
                { error: { code: result.code } },
                {
                    status:
                        result.code === "CARD_SUGGESTION_NOT_FOUND"
                            ? HTTP_STATUS.NOT_FOUND
                            : HTTP_STATUS.CONFLICT,
                }
            );
        }
        if (result.changed) {
            await recordCardAction(ctx, card, "suggestion_dismissed", {
                suggestion: { title: result.suggestion.title, draftSlug: null },
            });
        }
        return Response.json({
            data: toCardEventView(result.event, ctx.profile.id),
        });
    }
);
