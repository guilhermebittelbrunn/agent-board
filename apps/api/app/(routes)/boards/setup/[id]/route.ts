import { after } from "next/server";
import { resolveRepoSetupTarget } from "@/(shared)/lib/repo-setup/repo-setup-target";
import { settleAdaptationRun } from "@/(shared)/lib/repo-setup/setup-adaptation";
import { refreshRepoSetupPullRequest } from "@/(shared)/lib/repo-setup/setup-pull-request";
import { advanceRepoSetup } from "@/(shared)/lib/repo-setup/setup-writer";
import {
    type RouteIdParamsContext,
    resolveIdFromContext,
} from "@/(shared)/lib/resolve-route-id";
import { toRepoSetupDTO } from "@/(shared)/mappers/repo-setup.mapper";
import { repoSetupRepository } from "@/(shared)/repositories/repo-setup.repository";
import { runRepository } from "@/(shared)/repositories/run.repository";
import { requireSessionApi } from "@/app/(guards)/session";

export const maxDuration = 300;

export const GET = requireSessionApi<RouteIdParamsContext>(
    async (_req, ctx) => {
        const target = await resolveRepoSetupTarget(
            ctx.profile,
            await resolveIdFromContext(ctx)
        );
        if (!target.ok) {
            return target.response;
        }
        const now = new Date();
        const leaseLapsed =
            target.setup.leaseUntil === null ||
            Date.parse(target.setup.leaseUntil) <= now.getTime();
        if (target.setup.status === "writing" && leaseLapsed) {
            after(() => advanceRepoSetup(target.setup.id));
        }
        await settleAdaptationRun(target.setup, now);
        const current =
            (await repoSetupRepository.findById(target.setup.id)) ??
            target.setup;
        const setup = await refreshRepoSetupPullRequest(
            target.client,
            current,
            now
        );
        const run =
            setup.status === "adapting" && setup.runId !== null
                ? await runRepository.findById(setup.runId)
                : null;
        return Response.json({ data: toRepoSetupDTO(setup, run) });
    }
);
