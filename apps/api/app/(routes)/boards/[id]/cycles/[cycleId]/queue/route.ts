import { editQueue } from "@/(shared)/lib/orchestrator/cycle";
import { parseRequestJson } from "@/(shared)/lib/parse-request-json";
import { toCycleDTO } from "@/(shared)/mappers/cycle.mapper";
import { parseCycleQueueEdit } from "@/(shared)/validation/cycle.schema";
import { requireBoardApi } from "@/app/(guards)/board";

type CycleRouteParams = { id: string; cycleId: string };

/** Reorders or takes out a pending item of a running or paused cycle. */
export const POST = requireBoardApi<CycleRouteParams>(
    "trigger",
    async (req, ctx) => {
        const body = await parseRequestJson(req);
        if (!body.ok) {
            return body.response;
        }
        const parsed = parseCycleQueueEdit(body.value);
        if (!parsed.ok) {
            return parsed.response;
        }
        const result = await editQueue({
            board: ctx.board,
            cycleId: ctx.params.cycleId,
            edit: parsed.value,
            by: { userId: ctx.profile.id, login: ctx.member.login },
            now: new Date(),
        });
        if (!result.ok) {
            return Response.json(
                { error: { code: result.code } },
                { status: result.status }
            );
        }
        return Response.json({ data: toCycleDTO(result.cycle) });
    }
);
