import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { presentCard } from "@/(shared)/lib/card-artifact-image";
import { tickSafely } from "@/(shared)/lib/orchestrator/tick-safely";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { parseCardDetailQuery } from "@/(shared)/validation/card.schema";
import { requireBoardApi } from "@/app/(guards)/board";

type CardRouteParams = { id: string; slug: string };

export const GET = requireBoardApi<CardRouteParams>(
    "view",
    async (req, ctx) => {
        const query = parseCardDetailQuery(req);
        if (!query.ok) {
            return query.response;
        }
        await tickSafely(ctx.board, ctx.boardSync);
        const { revision } = ctx.boardSync;
        if (revision !== null && query.value.revision === revision) {
            return Response.json({
                data: null,
                meta: { revision, unchanged: true },
            });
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
        return Response.json({
            data: await presentCard(card),
            meta: { revision, unchanged: false },
        });
    }
);
