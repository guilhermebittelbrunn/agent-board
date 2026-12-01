import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { tickSafely } from "@/(shared)/lib/orchestrator/tick-safely";
import { toDiscoveryDetailDTO } from "@/(shared)/mappers/discovery.mapper";
import { discoveryRepository } from "@/(shared)/repositories/discovery.repository";
import { requireBoardApi } from "@/app/(guards)/board";

type DiscoveryRouteParams = { id: string; discoveryId: string };

export const GET = requireBoardApi<DiscoveryRouteParams>(
    "view",
    async (_req, ctx) => {
        await tickSafely(ctx.board, ctx.boardSync);
        const discovery = await discoveryRepository.findInBoard(
            ctx.board.id,
            ctx.params.discoveryId
        );
        if (discovery === null) {
            return Response.json(
                { error: { code: "DISCOVERY_NOT_FOUND" } },
                { status: HTTP_STATUS.NOT_FOUND }
            );
        }
        return Response.json({ data: toDiscoveryDetailDTO(discovery) });
    }
);
