import { listWaitingOf } from "@/(shared)/lib/board-waiting";
import { requireSessionApi } from "@/app/(guards)/session";

export const GET = requireSessionApi(async (_req, ctx) => {
    const data = await listWaitingOf(ctx.profile);
    return Response.json({ data });
});
