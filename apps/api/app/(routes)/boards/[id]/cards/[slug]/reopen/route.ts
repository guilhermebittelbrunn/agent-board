import { reopenPlacement } from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { presentCard } from "@/(shared)/lib/card-artifact-image";
import { recordReopenEvent } from "@/(shared)/lib/card-discard-events";
import { nextTasksOrder } from "@/(shared)/lib/card-order";
import { parseRequestJson } from "@/(shared)/lib/parse-request-json";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { parseReopenCard } from "@/(shared)/validation/card.schema";
import { requireBoardApi } from "@/app/(guards)/board";

type CardRouteParams = { id: string; slug: string };

const errorResponse = (code: string, status: number) =>
    Response.json({ error: { code } }, { status });

/** Brings a discarded card back, idle: to the stage it left when that stage still exists, else to Tasks. */
export const POST = requireBoardApi<CardRouteParams>(
    "trigger",
    async (req, ctx) => {
        const body = await parseRequestJson(req);
        if (!body.ok) {
            return body.response;
        }
        const parsed = parseReopenCard(body.value);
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
        const order = nextTasksOrder(
            await cardRepository.listByBoard(ctx.board.id)
        );
        const reopened = await cardRepository.reopen(card.id, {
            placement: (current) =>
                reopenPlacement(current, ctx.board.config, parsed.value.target),
            order,
            movedByUserId: ctx.profile.id,
        });
        if (!reopened.ok) {
            return errorResponse(
                reopened.code,
                reopened.code === "CARD_NOT_FOUND"
                    ? HTTP_STATUS.NOT_FOUND
                    : HTTP_STATUS.CONFLICT
            );
        }
        await recordReopenEvent({
            card: reopened.card,
            author: {
                kind: "person",
                userId: ctx.profile.id,
                login: ctx.member.login,
            },
            target: reopened.card.lane === "stage" ? "stage" : "tasks",
        });
        return Response.json({ data: await presentCard(reopened.card) });
    }
);
