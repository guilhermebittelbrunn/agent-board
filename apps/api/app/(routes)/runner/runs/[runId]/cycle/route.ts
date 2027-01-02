import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { onCycleWorkResult } from "@/(shared)/lib/orchestrator/cycle-integration";
import { parseRequestJson } from "@/(shared)/lib/parse-request-json";
import { requireRunnerApi } from "@/(shared)/lib/runner/runner-guard";
import { boardRepository } from "@/(shared)/repositories/board.repository";
import { runRepository } from "@/(shared)/repositories/run.repository";
import { parseCycleWorkResult } from "@/(shared)/validation/runner.schema";

type RunRouteParams = { runId: string };

export const maxDuration = 300;

/** What a run of a cycle did without a session; only the runner that holds the run may say it. */
export const POST = requireRunnerApi<RunRouteParams>(async (req, ctx) => {
    const body = await parseRequestJson(req);
    if (!body.ok) {
        return body.response;
    }
    const parsed = parseCycleWorkResult(body.value);
    if (!parsed.ok) {
        return parsed.response;
    }
    const run = await runRepository.findById(ctx.params.runId);
    if (run?.kind !== "cycle" || run.runnerId !== ctx.runner.id) {
        return Response.json(
            { error: { code: "RUNNER_RUN_MISMATCH" } },
            { status: HTTP_STATUS.FORBIDDEN }
        );
    }
    const board = await boardRepository.findById(run.boardId);
    if (board === null) {
        return Response.json(
            { error: { code: "BOARD_NOT_FOUND" } },
            { status: HTTP_STATUS.NOT_FOUND }
        );
    }
    const { ignored } = await onCycleWorkResult({
        board,
        run,
        result: parsed.value,
        now: ctx.now,
    });
    return Response.json({ data: { recorded: !ignored } });
});
