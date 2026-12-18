import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { after } from "next/server";
import { boardIdForRepository } from "@/(shared)/lib/board-import";
import { parseRequestJson } from "@/(shared)/lib/parse-request-json";
import { prepareRepoSetup } from "@/(shared)/lib/repo-setup/repo-setup-open";
import { advanceRepoSetup } from "@/(shared)/lib/repo-setup/setup-writer";
import { toRepoSetupDTO } from "@/(shared)/mappers/repo-setup.mapper";
import { repoSetupRepository } from "@/(shared)/repositories/repo-setup.repository";
import { parseOpenRepoSetup } from "@/(shared)/validation/repo-setup.schema";
import { requireSessionApi } from "@/app/(guards)/session";

export const maxDuration = 300;

export const POST = requireSessionApi(async (req, ctx) => {
    const body = await parseRequestJson(req);
    if (!body.ok) {
        return body.response;
    }
    const input = parseOpenRepoSetup(body.value);
    if (!input.ok) {
        return input.response;
    }

    const prepared = await prepareRepoSetup(ctx.profile, input.value);
    if (!prepared.ok) {
        return prepared.response;
    }

    const setup = await repoSetupRepository.openForRepository(
        boardIdForRepository(prepared.repositoryId),
        prepared.document,
        new Date()
    );
    if (setup === "in_progress") {
        return Response.json(
            { error: { code: "REPO_SETUP_IN_PROGRESS" } },
            { status: HTTP_STATUS.CONFLICT }
        );
    }
    after(() => advanceRepoSetup(setup.id));
    return Response.json(
        { data: toRepoSetupDTO(setup) },
        { status: HTTP_STATUS.ACCEPTED }
    );
});
