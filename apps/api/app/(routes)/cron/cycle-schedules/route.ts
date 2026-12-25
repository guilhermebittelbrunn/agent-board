import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { logEvent } from "@repo/shared/utils/helpers/log";
import type { NextRequest } from "next/server";
import { isFirestoreQuotaError } from "@/(shared)/infra/firestore-errors";
import { isBearer } from "@/(shared)/lib/cron-secret";
import { withFirestoreQuota } from "@/(shared)/lib/firestore-quota";
import { runDueCycleSchedule } from "@/(shared)/lib/orchestrator/cycle-schedule";
import { tickSafely } from "@/(shared)/lib/orchestrator/tick-safely";
import { UNREAD_BOARD_SYNC } from "@/(shared)/mappers/board.mapper";
import { boardRepository } from "@/(shared)/repositories/board.repository";
import { runRepository } from "@/(shared)/repositories/run.repository";
import { env } from "@/env";

export const maxDuration = 300;

/**
 * The daily fallback for boards nobody reads and no runner reaches: due schedules first, then
 * the clock of every board with a live run. Answers counts only, never board data.
 */
export const GET = withFirestoreQuota(async (req: NextRequest) => {
    const secret = env.CRON_SECRET;
    if (!secret) {
        return Response.json(
            { error: { code: "CRON_NOT_CONFIGURED" } },
            { status: HTTP_STATUS.SERVICE_UNAVAILABLE }
        );
    }
    if (!isBearer(req.headers.get("authorization"), secret)) {
        return Response.json(
            { error: { code: "CRON_UNAUTHORIZED" } },
            { status: HTTP_STATUS.UNAUTHORIZED }
        );
    }
    const now = new Date();
    const boards = await boardRepository.listWithCycleScheduleOn();
    let fired = 0;
    for (const board of boards) {
        try {
            if ((await runDueCycleSchedule(board, now)) !== null) {
                fired += 1;
            }
        } catch (error) {
            if (isFirestoreQuotaError(error)) {
                throw error;
            }
            logEvent("orchestrator", "cycle_schedule_failed", {
                boardId: board.id,
                name: error instanceof Error ? error.name : "unknown",
            });
        }
    }
    const active = await boardRepository.listByIds(
        await runRepository.listBoardIdsWithActiveRuns()
    );
    for (const board of active) {
        await tickSafely(board, UNREAD_BOARD_SYNC);
    }
    return Response.json({
        data: { boards: boards.length, fired, moved: active.length },
    });
});
