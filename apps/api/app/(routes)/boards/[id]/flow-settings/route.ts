import {
    diffFlowOverrides,
    flowOverridesOf,
    mergeFlowOverrides,
} from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { recordBoardActivity } from "@/(shared)/lib/activity-log";
import { toBoardView } from "@/(shared)/lib/board-view";
import { resolveExecutorFor } from "@/(shared)/lib/orchestrator/executor-choice";
import { parseRequestJson } from "@/(shared)/lib/parse-request-json";
import { boardRepository } from "@/(shared)/repositories/board.repository";
import { parseFlowSettings } from "@/(shared)/validation/run.schema";
import { requireBoardApi } from "@/app/(guards)/board";

/** Retries and automatic conflict resolution chosen on the board, over what board.yml says. */
export const PATCH = requireBoardApi("configure", async (req, ctx) => {
    const body = await parseRequestJson(req);
    if (!body.ok) {
        return body.response;
    }
    const parsed = parseFlowSettings(body.value);
    if (!parsed.ok) {
        return parsed.response;
    }
    const before = flowOverridesOf(ctx.board.flowSettings);
    const after = mergeFlowOverrides(ctx.board.flowSettings, parsed.value);
    const updated = await boardRepository.updateFlowSettings(
        ctx.board.id,
        after
    );
    if (!updated) {
        return Response.json(
            { error: { code: "BOARD_NOT_FOUND" } },
            { status: HTTP_STATUS.NOT_FOUND }
        );
    }
    const changes = diffFlowOverrides(before, after);
    if (changes.length > 0) {
        await recordBoardActivity(
            { ...ctx, boardId: ctx.board.id },
            { kind: "flow_settings", changes }
        );
    }
    return Response.json({
        data: toBoardView(
            updated,
            ctx.access,
            await resolveExecutorFor(ctx.profile.id, new Date(), ctx.board.id)
        ),
    });
});
