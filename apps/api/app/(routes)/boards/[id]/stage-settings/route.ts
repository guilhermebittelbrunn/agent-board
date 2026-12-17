import {
    boardColumns,
    diffColumnColors,
    diffStageSettings,
} from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { recordBoardActivity } from "@/(shared)/lib/activity-log";
import { toBoardView } from "@/(shared)/lib/board-view";
import { resolveExecutorFor } from "@/(shared)/lib/orchestrator/executor-choice";
import { parseRequestJson } from "@/(shared)/lib/parse-request-json";
import { toStageSettings } from "@/(shared)/mappers/board.mapper";
import { boardRepository } from "@/(shared)/repositories/board.repository";
import { parseStageSettings } from "@/(shared)/validation/run.schema";
import { requireBoardApi } from "@/app/(guards)/board";

/** The board's own limits, approval and colors per stage; columns, commands and models stay in board.yml. */
export const PATCH = requireBoardApi("configure", async (req, ctx) => {
    const body = await parseRequestJson(req);
    if (!body.ok) {
        return body.response;
    }
    const parsed = parseStageSettings(body.value);
    if (!parsed.ok) {
        return parsed.response;
    }
    const known = new Set(ctx.board.config.stages.map((stage) => stage.key));
    const columnIds = new Set<string>(
        boardColumns(ctx.board.config).map((column) => column.id)
    );
    const colors = parsed.value.colors;
    if (
        Object.keys(parsed.value.stages).some((key) => !known.has(key)) ||
        (colors && Object.keys(colors).some((id) => !columnIds.has(id)))
    ) {
        return Response.json(
            { error: { code: "VALIDATION_FAILED" } },
            { status: HTTP_STATUS.BAD_REQUEST }
        );
    }

    const stageSettings = toStageSettings(
        parsed.value.stages,
        ctx.board.config
    );
    const updated = await boardRepository.updateStageSettings(
        ctx.board.id,
        stageSettings,
        colors
    );
    if (!updated) {
        return Response.json(
            { error: { code: "BOARD_NOT_FOUND" } },
            { status: HTTP_STATUS.NOT_FOUND }
        );
    }
    const changes = [
        ...diffStageSettings(ctx.board.stageSettings, stageSettings),
        ...(colors ? diffColumnColors(ctx.board.columnColors, colors) : []),
    ];
    if (changes.length > 0) {
        await recordBoardActivity(
            { ...ctx, boardId: ctx.board.id },
            { kind: "stage_settings", changes }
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
