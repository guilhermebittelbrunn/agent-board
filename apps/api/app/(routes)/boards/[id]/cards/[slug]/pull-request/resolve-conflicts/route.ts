import { presentCard } from "@/(shared)/lib/card-artifact-image";
import { parseRequestJson } from "@/(shared)/lib/parse-request-json";
import { runPullRequestAction } from "@/(shared)/lib/pull-request/pull-request-actions";
import { parsePullRequestAction } from "@/(shared)/validation/pull-request-action.schema";
import { requireBoardApi } from "@/app/(guards)/board";

type CardRouteParams = { id: string; slug: string };

export const POST = requireBoardApi<CardRouteParams>(
    "trigger",
    async (req, ctx) => {
        const body = await parseRequestJson(req);
        if (!body.ok) {
            return body.response;
        }
        const parsed = parsePullRequestAction(body.value);
        if (!parsed.ok) {
            return parsed.response;
        }
        const result = await runPullRequestAction({
            action: "resolve_conflicts",
            board: ctx.board,
            slug: ctx.params.slug,
            expectedHeadSha: parsed.value.expectedHeadSha,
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
