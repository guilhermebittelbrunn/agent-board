import { toRunnerDTO } from "@/(shared)/mappers/runner.mapper";
import { runnerRepository } from "@/(shared)/repositories/runner.repository";
import { requireSessionApi } from "@/app/(guards)/session";

/** The person's own runners, never anyone else's, and never a token or its hash. */
export const GET = requireSessionApi(async (_req, ctx) => {
    const now = new Date();
    const runners = await runnerRepository.listByUser(ctx.profile.id);
    const runs = await runnerRepository.findRunsByIds(
        runners.flatMap((runner) => runner.currentRunIds)
    );
    const data = runners
        .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
        .map((runner) =>
            toRunnerDTO(
                runner,
                runner.currentRunIds.flatMap((runId) => runs.get(runId) ?? []),
                now
            )
        );
    return Response.json({ data });
});
