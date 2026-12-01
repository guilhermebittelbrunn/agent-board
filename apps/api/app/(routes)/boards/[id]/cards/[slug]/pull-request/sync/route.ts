import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { presentCard } from "@/(shared)/lib/card-artifact-image";
import { syncCardPullRequest } from "@/(shared)/lib/pull-request/pull-request-sync";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { requireBoardApi } from "@/app/(guards)/board";

type CardRouteParams = { id: string; slug: string };

const errorResponse = (code: string, status: number): Response =>
    Response.json({ error: { code } }, { status });

/**
 * Reads the card's pull request on GitHub now, ignoring the interval of the automatic check.
 * Anyone who can see the board may ask; the floor per card keeps repeated clicks from
 * spending the installation's quota.
 */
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
        const result = await syncCardPullRequest({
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
