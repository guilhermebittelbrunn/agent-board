import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { githubErrorResponse } from "@/(shared)/lib/github/github-errors";
import { resolveRepoSetupTarget } from "@/(shared)/lib/repo-setup/repo-setup-target";
import {
    type RouteIdParamsContext,
    resolveIdFromContext,
} from "@/(shared)/lib/resolve-route-id";
import { toRepoSetupDTO } from "@/(shared)/mappers/repo-setup.mapper";
import { repoSetupRepository } from "@/(shared)/repositories/repo-setup.repository";
import { requireSessionApi } from "@/app/(guards)/session";

export const POST = requireSessionApi<RouteIdParamsContext>(
    async (_req, ctx) => {
        const target = await resolveRepoSetupTarget(
            ctx.profile,
            await resolveIdFromContext(ctx)
        );
        if (!target.ok) {
            return target.response;
        }
        const { setup, client } = target;
        if (
            setup.status !== "ready" ||
            setup.pullRequest === null ||
            setup.headSha === null
        ) {
            return Response.json(
                { error: { code: "REPO_SETUP_NOT_READY" } },
                { status: HTTP_STATUS.CONFLICT }
            );
        }
        const { installationId, owner, name } = setup.repository;
        try {
            await client.mergePullRequest(
                { installationId, owner, name },
                setup.pullRequest.number,
                { sha: setup.headSha, method: "squash" }
            );
        } catch (error) {
            const response = githubErrorResponse(error);
            if (!response) {
                throw error;
            }
            return response;
        }
        await repoSetupRepository.save(
            setup.id,
            { status: "merged" },
            new Date()
        );
        const merged = await repoSetupRepository.findById(setup.id);
        return Response.json({ data: toRepoSetupDTO(merged ?? setup) });
    }
);
