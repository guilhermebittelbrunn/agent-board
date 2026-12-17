import { recordBoardActivity } from "@/(shared)/lib/activity-log";
import { toBoardView } from "@/(shared)/lib/board-view";
import { pauseDispatches } from "@/(shared)/lib/orchestrator/dispatch-pause";
import { resolveExecutorFor } from "@/(shared)/lib/orchestrator/executor-choice";
import { parseRequestJson } from "@/(shared)/lib/parse-request-json";
import { parsePauseDispatches } from "@/(shared)/validation/board.schema";
import { requireBoardApi } from "@/app/(guards)/board";

/** Pausing a board that is already paused changes nothing and answers 200. */
export const POST = requireBoardApi("pauseDispatches", async (req, ctx) => {
    const body = await parseRequestJson(req);
    if (!body.ok) {
        return body.response;
    }
    const parsed = parsePauseDispatches(body.value);
    if (!parsed.ok) {
        return parsed.response;
    }
    const result = await pauseDispatches({
        board: ctx.board,
        by: { userId: ctx.profile.id, login: ctx.member.login },
        stopRuns: parsed.value.stopRuns,
    });
    if (!result.ok) {
        return Response.json(
            { error: { code: result.code } },
            { status: result.status }
        );
    }
    if (result.changed || result.stoppedRuns > 0) {
        await recordBoardActivity(
            { ...ctx, boardId: ctx.board.id },
            { kind: "dispatch_pause", stoppedRuns: result.stoppedRuns }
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
