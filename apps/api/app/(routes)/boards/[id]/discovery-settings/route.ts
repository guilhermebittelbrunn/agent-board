import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { recordBoardActivity } from "@/(shared)/lib/activity-log";
import { toBoardView } from "@/(shared)/lib/board-view";
import { resolveExecutorFor } from "@/(shared)/lib/orchestrator/executor-choice";
import { parseRequestJson } from "@/(shared)/lib/parse-request-json";
import { boardRepository } from "@/(shared)/repositories/board.repository";
import { parseDiscoverySettings } from "@/(shared)/validation/discovery.schema";
import { requireBoardApi } from "@/app/(guards)/board";

/** Whether discoveries may search the web. A discovery already running keeps what it started with. */
export const PATCH = requireBoardApi("configure", async (req, ctx) => {
    const body = await parseRequestJson(req);
    if (!body.ok) {
        return body.response;
    }
    const parsed = parseDiscoverySettings(body.value);
    if (!parsed.ok) {
        return parsed.response;
    }
    const updated = await boardRepository.updateDiscoverySettings(
        ctx.board.id,
        parsed.value
    );
    if (!updated) {
        return Response.json(
            { error: { code: "BOARD_NOT_FOUND" } },
            { status: HTTP_STATUS.NOT_FOUND }
        );
    }
    const before = ctx.board.discoverySettings.webSearch;
    if (before !== parsed.value.webSearch) {
        await recordBoardActivity(
            { ...ctx, boardId: ctx.board.id },
            {
                kind: "discovery_settings",
                webSearch: { before, after: parsed.value.webSearch },
            }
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
