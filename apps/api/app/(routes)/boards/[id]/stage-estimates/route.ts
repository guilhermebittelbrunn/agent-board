import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { logEvent } from "@repo/shared/utils/helpers/log";
import { isMissingIndexError } from "@/(shared)/lib/pagination";
import { loadStageEstimates } from "@/(shared)/lib/stage-estimates";
import { requireBoardApi } from "@/app/(guards)/board";

export const GET = requireBoardApi("view", async (_req, ctx) => {
    try {
        return Response.json({ data: await loadStageEstimates(ctx.board) });
    } catch (error) {
        if (isMissingIndexError(error)) {
            logEvent("flow-metrics", "stage-estimates-index-missing");
            return Response.json(
                { error: { code: "STAGE_ESTIMATES_INDEX_MISSING" } },
                { status: HTTP_STATUS.SERVICE_UNAVAILABLE }
            );
        }
        throw error;
    }
});
