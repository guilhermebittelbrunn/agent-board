import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { after } from "next/server";
import { resolveRepoSetupTarget } from "@/(shared)/lib/repo-setup/repo-setup-target";
import {
    recheckRepoSetup,
    skipAdaptation,
} from "@/(shared)/lib/repo-setup/setup-adaptation";
import {
    type RouteIdParamsContext,
    resolveIdFromContext,
} from "@/(shared)/lib/resolve-route-id";
import { toRepoSetupDTO } from "@/(shared)/mappers/repo-setup.mapper";
import { repoSetupRepository } from "@/(shared)/repositories/repo-setup.repository";
import { requireSessionApi } from "@/app/(guards)/session";

export const maxDuration = 300;

export const POST = requireSessionApi<RouteIdParamsContext>(
    async (_req, ctx) => {
        const target = await resolveRepoSetupTarget(
            ctx.profile,
            await resolveIdFromContext(ctx)
        );
        if (!target.ok) {
            return target.response;
        }
        const { setup } = target;
        const adaptationFailed =
            setup.status === "failed" &&
            setup.failure?.code === "REPO_SETUP_ADAPTATION_FAILED";
        if (setup.status !== "adapting" && !adaptationFailed) {
            return Response.json(
                { error: { code: "REPO_SETUP_NOT_READY" } },
                { status: HTTP_STATUS.CONFLICT }
            );
        }
        await skipAdaptation(
            setup,
            { userId: ctx.profile.id, login: ctx.profile.github?.login ?? "" },
            new Date()
        );
        after(() => recheckRepoSetup(setup.id));
        const skipped = await repoSetupRepository.findById(setup.id);
        return Response.json(
            { data: toRepoSetupDTO(skipped ?? setup) },
            { status: HTTP_STATUS.ACCEPTED }
        );
    }
);
