import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { isUsableDocumentId } from "@/(shared)/lib/pagination";
import { toRunSessionDTO } from "@/(shared)/mappers/run-session.mapper";
import { runRepository } from "@/(shared)/repositories/run.repository";
import { runSessionRepository } from "@/(shared)/repositories/run-session.repository";
import { requireBoardApi } from "@/app/(guards)/board";

type RunRouteParams = { id: string; slug: string; runId: string };

const notFound = () =>
    Response.json(
        { error: { code: "RUN_NOT_FOUND" } },
        { status: HTTP_STATUS.NOT_FOUND }
    );

/**
 * The summary of what the agent did in a run. A run from another board or card answers like
 * one that does not exist. A run with no session still answers 200, so the screen can say why.
 */
export const GET = requireBoardApi<RunRouteParams>(
    "view",
    async (_req, ctx) => {
        const { runId, slug } = ctx.params;
        if (!isUsableDocumentId(runId)) {
            return notFound();
        }
        const session = await runSessionRepository.findById(runId);
        if (session) {
            return session.boardId === ctx.board.id && session.slug === slug
                ? Response.json({ data: toRunSessionDTO(session, runId) })
                : notFound();
        }
        const run = await runRepository.findById(runId);
        if (!run || run.boardId !== ctx.board.id || run.slug !== slug) {
            return notFound();
        }
        return Response.json({ data: toRunSessionDTO(null, runId) });
    }
);
