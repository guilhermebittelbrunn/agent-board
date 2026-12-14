import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { recordBoardActivity } from "@/(shared)/lib/activity-log";
import { toBoardView } from "@/(shared)/lib/board-view";
import { resolveExecutorFor } from "@/(shared)/lib/orchestrator/executor-choice";
import { parseRequestJson } from "@/(shared)/lib/parse-request-json";
import { boardRepository } from "@/(shared)/repositories/board.repository";
import { parseCycleSchedule } from "@/(shared)/validation/cycle.schema";
import { requireBoardApi } from "@/app/(guards)/board";

/** Saving it on makes the saver the owner: the cycles it starts run on that person's credential. */
export const PUT = requireBoardApi("editCycleSchedule", async (req, ctx) => {
    const body = await parseRequestJson(req);
    if (!body.ok) {
        return body.response;
    }
    const parsed = parseCycleSchedule(body.value);
    if (!parsed.ok) {
        return parsed.response;
    }
    const now = new Date();
    const updated = await boardRepository.saveCycleSchedule(
        ctx.board.id,
        parsed.value,
        {
            userId: ctx.profile.id,
            login: ctx.member.login,
            githubId: ctx.member.githubId ?? ctx.profile.github?.id ?? "",
        },
        now
    );
    if (!updated) {
        return Response.json(
            { error: { code: "BOARD_NOT_FOUND" } },
            { status: HTTP_STATUS.NOT_FOUND }
        );
    }
    if ((ctx.board.cycleSchedule?.enabled ?? false) !== parsed.value.enabled) {
        await recordBoardActivity(
            { ...ctx, boardId: ctx.board.id },
            { kind: "cycle_schedule", enabled: parsed.value.enabled }
        );
    }
    return Response.json({
        data: toBoardView(
            updated,
            ctx.access,
            await resolveExecutorFor(ctx.profile.id, now, ctx.board.id)
        ),
    });
});
