import { resumeCycle } from "@/(shared)/lib/orchestrator/cycle";
import { toCycleDTO } from "@/(shared)/mappers/cycle.mapper";
import { requireBoardApi } from "@/app/(guards)/board";

type CycleRouteParams = { id: string; cycleId: string };

/** Resumes a paused cycle: free slots start items and the queued runs are released. */
export const POST = requireBoardApi<CycleRouteParams>(
    "trigger",
    async (_req, ctx) => {
        const result = await resumeCycle({
            board: ctx.board,
            cycleId: ctx.params.cycleId,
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
