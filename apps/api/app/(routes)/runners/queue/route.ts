import { reorderRunnerQueueSchema } from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { parseRequestJson } from "@/(shared)/lib/parse-request-json";
import { readRunnerQueue } from "@/(shared)/lib/runner/runner-queue";
import { runnerRepository } from "@/(shared)/repositories/runner.repository";
import { requireSessionApi } from "@/app/(guards)/session";

const errorResponse = (code: string, status: number) =>
    Response.json({ error: { code } }, { status });

/** The person's own runs waiting for a runner, never anyone else's. */
export const GET = requireSessionApi(async (_req, ctx) =>
    Response.json({ data: await readRunnerQueue(ctx.profile.id, new Date()) })
);

/**
 * The body is the whole queue in the order the person saw. A set that differs from what waits now
 * is refused, so a foreign or already claimed id never reveals whether it exists.
 */
export const PUT = requireSessionApi(async (req, ctx) => {
    const body = await parseRequestJson(req);
    if (!body.ok) {
        return body.response;
    }
    const parsed = reorderRunnerQueueSchema.safeParse(body.value);
    if (!parsed.success) {
        return errorResponse("VALIDATION_FAILED", HTTP_STATUS.BAD_REQUEST);
    }
    const now = new Date();
    const result = await runnerRepository.reorderQueue(
        ctx.profile.id,
        parsed.data.runIds,
        now
    );
    if (result === "stale") {
        return errorResponse("RUNNER_QUEUE_STALE", HTTP_STATUS.CONFLICT);
    }
    return Response.json({ data: await readRunnerQueue(ctx.profile.id, now) });
});
