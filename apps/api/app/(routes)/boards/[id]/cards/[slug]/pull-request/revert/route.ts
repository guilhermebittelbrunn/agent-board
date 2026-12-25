import { presentCard } from "@/(shared)/lib/card-artifact-image";
import { parseRequestJson } from "@/(shared)/lib/parse-request-json";
import { requestDeliveryRevert } from "@/(shared)/lib/pull-request/delivery-revert";
import { parseRevertDelivery } from "@/(shared)/validation/delivery-revert.schema";
import { requireBoardApi } from "@/app/(guards)/board";

type CardRouteParams = { id: string; slug: string };

export const POST = requireBoardApi<CardRouteParams>(
    "trigger",
    async (req, ctx) => {
        const body = await parseRequestJson(req);
        if (!body.ok) {
            return body.response;
        }
        const parsed = parseRevertDelivery(body.value);
        if (!parsed.ok) {
            return parsed.response;
        }
        const result = await requestDeliveryRevert({
            board: ctx.board,
            slug: ctx.params.slug,
            reason: parsed.value.reason,
            by: { userId: ctx.profile.id, login: ctx.member.login },
        });
        if (!result.ok) {
            return Response.json(
                { error: { code: result.code } },
                { status: result.status }
            );
        }
        return Response.json({ data: await presentCard(result.card) });
    }
);
