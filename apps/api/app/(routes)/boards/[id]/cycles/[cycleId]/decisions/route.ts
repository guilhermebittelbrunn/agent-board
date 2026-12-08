import { reviewCycleDecision } from "@/(shared)/lib/orchestrator/cycle-decisions";
import { parseRequestJson } from "@/(shared)/lib/parse-request-json";
import { parseReviewCycleDecision } from "@/(shared)/validation/cycle.schema";
import { requireBoardApi } from "@/app/(guards)/board";

type CycleRouteParams = { id: string; cycleId: string };

/** Records a person's agreement or change on one decision a cycle's agent took alone. */
export const POST = requireBoardApi<CycleRouteParams>(
    "trigger",
    async (req, ctx) => {
        const body = await parseRequestJson(req);
        if (!body.ok) {
            return body.response;
        }
        const parsed = parseReviewCycleDecision(body.value);
        if (!parsed.ok) {
            return parsed.response;
        }
        const result = await reviewCycleDecision({
            board: ctx.board,
            cycleId: ctx.params.cycleId,
            input: parsed.value,
            by: { userId: ctx.profile.id, login: ctx.member.login },
            now: new Date(),
        });
        if (!result.ok) {
            return Response.json(
                { error: { code: result.code } },
                { status: result.status }
            );
        }
        return Response.json({ data: result.decision });
    }
);
