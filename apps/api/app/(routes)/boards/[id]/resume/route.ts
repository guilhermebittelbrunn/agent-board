import { recordBoardActivity } from "@/(shared)/lib/activity-log";
import { toBoardView } from "@/(shared)/lib/board-view";
import { resumeDispatches } from "@/(shared)/lib/orchestrator/dispatch-pause";
import { resolveExecutorFor } from "@/(shared)/lib/orchestrator/executor-choice";
import { requireBoardApi } from "@/app/(guards)/board";

/** Resuming a board that is not paused changes nothing and answers 200. */
export const POST = requireBoardApi("pauseDispatches", async (_req, ctx) => {
    const result = await resumeDispatches({ board: ctx.board });
    if (!result.ok) {
        return Response.json(
            { error: { code: result.code } },
            { status: result.status }
        );
    }
    if (result.changed) {
        await recordBoardActivity(
            { ...ctx, boardId: ctx.board.id },
            { kind: "dispatch_resume" }
        );
    }
    return Response.json({
        data: toBoardView(
            result.board,
            ctx.access,
            await resolveExecutorFor(ctx.profile.id, new Date(), ctx.board.id)
        ),
    });
});
