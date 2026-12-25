import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { presentCard } from "@/(shared)/lib/card-artifact-image";
import { parseRequestJson } from "@/(shared)/lib/parse-request-json";
import { planStartOnRelease } from "@/(shared)/lib/start-on-release";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { parseStartOnRelease } from "@/(shared)/validation/card.schema";
import { requireBoardApi } from "@/app/(guards)/board";

type CardRouteParams = { id: string; slug: string };

const errorResponse = (code: string, status: number) =>
    Response.json({ error: { code } }, { status });

/** Marks or unmarks "start when released". The mark spends the credential of the session, so it takes the trigger role. */
export const POST = requireBoardApi<CardRouteParams>(
    "trigger",
    async (req, ctx) => {
        const body = await parseRequestJson(req);
        if (!body.ok) {
            return body.response;
        }
        const parsed = parseStartOnRelease(body.value);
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
        const result = await cardRepository.setStartOnRelease(
            card.id,
            (current) =>
                planStartOnRelease(current, parsed.value.enabled, {
                    userId: ctx.profile.id,
                    login: ctx.member.login,
                    githubId:
                        ctx.member.githubId ?? ctx.profile.github?.id ?? "",
                    at: new Date(),
                })
        );
        if (!result.ok) {
            return errorResponse(result.code, result.status);
        }
        return Response.json({ data: await presentCard(result.card) });
    }
);
