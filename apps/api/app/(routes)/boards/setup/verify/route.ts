import { resolveRepoSetupAccess } from "@/(shared)/lib/repo-setup/repo-setup-access";
import { parseBoardPreviewQuery } from "@/(shared)/validation/board.schema";
import { requireSessionApi } from "@/app/(guards)/session";

export const GET = requireSessionApi(async (req, ctx) => {
    const query = parseBoardPreviewQuery(req);
    if (!query.ok) {
        return query.response;
    }

    const access = await resolveRepoSetupAccess(
        ctx.profile,
        query.value.repository
    );
    if (!access.ok) {
        return access.response;
    }
    return Response.json({ data: access.verification });
});
