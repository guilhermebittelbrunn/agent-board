import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { after } from "next/server";
import { resolveRepoSetupTarget } from "@/(shared)/lib/repo-setup/repo-setup-target";
import { advanceRepoSetup } from "@/(shared)/lib/repo-setup/setup-writer";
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
        if (setup.status !== "failed" && setup.status !== "check_failed") {
            return Response.json(
                { error: { code: "REPO_SETUP_NOT_READY" } },
                { status: HTTP_STATUS.CONFLICT }
            );
        }
        await repoSetupRepository.save(
            setup.id,
            { status: "writing", failure: null, leaseUntil: null },
            new Date()
        );
        after(() => advanceRepoSetup(setup.id));
        const reopened = await repoSetupRepository.findById(setup.id);
        return Response.json(
            { data: toRepoSetupDTO(reopened ?? setup) },
            { status: HTTP_STATUS.ACCEPTED }
        );
    }
);
