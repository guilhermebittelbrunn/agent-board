import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { logEvent } from "@repo/shared/utils/helpers/log";
import { loadFlowMetrics } from "@/(shared)/lib/flow-metrics";
import { isMissingIndexError } from "@/(shared)/lib/pagination";
import { parseFlowMetricsQuery } from "@/(shared)/validation/flow-metrics.schema";
import { requireBoardApi } from "@/app/(guards)/board";

export const GET = requireBoardApi("view", async (req, ctx) => {
    const query = parseFlowMetricsQuery(req);
    if (!query.ok) {
        return query.response;
    }

    try {
        return Response.json({
            data: await loadFlowMetrics(ctx.board, query.value),
        });
    } catch (error) {
        if (isMissingIndexError(error)) {
            logEvent("flow-metrics", "index-missing");
            return Response.json(
                { error: { code: "FLOW_METRICS_INDEX_MISSING" } },
                { status: HTTP_STATUS.SERVICE_UNAVAILABLE }
            );
        }
        throw error;
    }
});
