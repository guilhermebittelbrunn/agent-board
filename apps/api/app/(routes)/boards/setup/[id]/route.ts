import { after } from "next/server";
import { resolveRepoSetupTarget } from "@/(shared)/lib/repo-setup/repo-setup-target";
import { refreshRepoSetupPullRequest } from "@/(shared)/lib/repo-setup/setup-pull-request";
import { advanceRepoSetup } from "@/(shared)/lib/repo-setup/setup-writer";
import {
    type RouteIdParamsContext,
    resolveIdFromContext,
} from "@/(shared)/lib/resolve-route-id";
import { toRepoSetupDTO } from "@/(shared)/mappers/repo-setup.mapper";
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
        const setup = await refreshRepoSetupPullRequest(
            target.client,
            target.setup,
            now
        );
        return Response.json({ data: toRepoSetupDTO(setup) });
    }
);
