import { executorOptionsFor } from "@/(shared)/lib/orchestrator/executor-choice";
import { requireBoardApi } from "@/app/(guards)/board";

/** What the signed-in person can choose for each stage now; read when a dialog opens, never on the board poll. */
export const GET = requireBoardApi("trigger", async (_req, ctx) =>
    Response.json({
        data: await executorOptionsFor(ctx.profile.id, ctx.board, new Date()),
    })
);
