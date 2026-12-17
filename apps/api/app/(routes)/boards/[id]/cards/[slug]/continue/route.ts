import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { recordCardAction } from "@/(shared)/lib/activity-log";
import { presentCard } from "@/(shared)/lib/card-artifact-image";
import { continueStage } from "@/(shared)/lib/orchestrator/continue-stage";
import { requireBoardApi } from "@/app/(guards)/board";

type CardRouteParams = { id: string; slug: string };

/** Continues, on the runner that kept its session, the stage that hit the turn limit. */
export const POST = requireBoardApi<CardRouteParams>(
    "trigger",
    async (_req, ctx) => {
        const result = await continueStage({
            board: ctx.board,
            slug: ctx.params.slug,
            by: { userId: ctx.profile.id, login: ctx.member.login },
        });
        if (!result.ok) {
            return Response.json(
                { error: { code: result.code } },
                { status: result.status }
            );
        }
        await recordCardAction(ctx, result.card, "continue_stage", {
            requestedExecutor: result.run.requestedExecutor,
            modelOverride: result.run.modelOverride,
        });
        return Response.json(
            { data: await presentCard(result.card) },
            { status: HTTP_STATUS.CREATED }
        );
    }
);
