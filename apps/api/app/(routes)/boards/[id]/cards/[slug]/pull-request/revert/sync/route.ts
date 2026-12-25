import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { presentCard } from "@/(shared)/lib/card-artifact-image";
import { syncDeliveryRevert } from "@/(shared)/lib/pull-request/delivery-revert-state";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { requireBoardApi } from "@/app/(guards)/board";

type CardRouteParams = { id: string; slug: string };

const errorResponse = (code: string, status: number): Response =>
    Response.json({ error: { code } }, { status });

export const POST = requireBoardApi<CardRouteParams>(
    "view",
    async (_req, ctx) => {
        const card = await cardRepository.findBySlug(
            ctx.board.id,
            ctx.params.slug
        );
        if (!card) {
            return errorResponse("CARD_NOT_FOUND", HTTP_STATUS.NOT_FOUND);
        }
        const result = await syncDeliveryRevert({
            board: ctx.board,
            card,
            force: true,
        });
        if (!result.ok) {
            return errorResponse(result.code, result.status);
        }
        return Response.json({ data: await presentCard(result.card) });
    }
);
