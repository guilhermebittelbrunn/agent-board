import { SPEC_STAGE_KEY } from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { startDiscovery } from "@/(shared)/lib/discovery/discovery-start";
import { chooseExecutorFor } from "@/(shared)/lib/orchestrator/executor-choice";
import { executorRefusal } from "@/(shared)/lib/orchestrator/executor-refusal";
import { pumpBoard } from "@/(shared)/lib/orchestrator/orchestrator";
import { tickSafely } from "@/(shared)/lib/orchestrator/tick-safely";
import { parseRequestJson } from "@/(shared)/lib/parse-request-json";
import { toDiscoveryDTO } from "@/(shared)/mappers/discovery.mapper";
import { discoveryRepository } from "@/(shared)/repositories/discovery.repository";
import { parseCreateDiscovery } from "@/(shared)/validation/discovery.schema";
import { requireBoardApi } from "@/app/(guards)/board";

const errorResponse = (code: string, status: number) =>
    Response.json({ error: { code } }, { status });

export const GET = requireBoardApi("view", async (_req, ctx) => {
    await tickSafely(ctx.board, ctx.boardSync);
    const discoveries = await discoveryRepository.listByBoard(ctx.board.id);
    return Response.json({ data: discoveries.map(toDiscoveryDTO) });
});

/**
 * Queues a discovery on the runner of whoever asked. Without an executor nothing is created:
 * a discovery that nobody can run would only block the next one.
 */
export const POST = requireBoardApi("trigger", async (req, ctx) => {
    const body = await parseRequestJson(req);
    if (!body.ok) {
        return body.response;
    }
    const parsed = parseCreateDiscovery(body.value);
    if (!parsed.ok) {
        return parsed.response;
    }
    if (
        parsed.value.sources.includes("web") &&
        !ctx.board.discoverySettings.webSearch
    ) {
        return errorResponse(
            "DISCOVERY_WEB_SEARCH_DISABLED",
            HTTP_STATUS.UNPROCESSABLE_ENTITY
        );
    }
    const now = new Date();
    const choice = await chooseExecutorFor(
        ctx.profile.id,
        now,
        ctx.board.config.specAuthoring,
        {
            boardId: ctx.board.id,
            stageKey: SPEC_STAGE_KEY,
            requested: parsed.value.requestedExecutor,
        }
    );
    if (!choice.ok) {
        const refusal = executorRefusal(choice.refusal);
        return errorResponse(refusal.code, refusal.status);
    }
    const started = await startDiscovery({
        board: ctx.board,
        params: parsed.value,
        by: { userId: ctx.profile.id, login: ctx.member.login },
        now,
    });
    if (!started.ok) {
        return errorResponse(started.code, started.status);
    }
    await pumpBoard(ctx.board, now);
    const stored =
        (await discoveryRepository.findById(started.discovery.id)) ??
        started.discovery;
    return Response.json(
        { data: toDiscoveryDTO(stored) },
        { status: HTTP_STATUS.CREATED }
    );
});
