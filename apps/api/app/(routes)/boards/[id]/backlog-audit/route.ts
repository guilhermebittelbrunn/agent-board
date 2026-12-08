import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { auditKitRefusal } from "@/(shared)/lib/backlog-audit/backlog-audit-kit";
import { refreshAuditPullRequest } from "@/(shared)/lib/backlog-audit/backlog-audit-pull-request";
import { startBacklogAudit } from "@/(shared)/lib/backlog-audit/backlog-audit-start";
import { getGithubClient } from "@/(shared)/lib/github/github-client";
import { githubAppNotConfiguredResponse } from "@/(shared)/lib/github/github-errors";
import { chooseExecutorFor } from "@/(shared)/lib/orchestrator/executor-choice";
import { executorRefusal } from "@/(shared)/lib/orchestrator/executor-refusal";
import { pumpBoard } from "@/(shared)/lib/orchestrator/orchestrator";
import { tickSafely } from "@/(shared)/lib/orchestrator/tick-safely";
import { toBacklogAuditDTO } from "@/(shared)/mappers/backlog-audit.mapper";
import { backlogAuditRepository } from "@/(shared)/repositories/backlog-audit.repository";
import { requireBoardApi } from "@/app/(guards)/board";

const errorResponse = (code: string, status: number) =>
    Response.json({ error: { code } }, { status });

export const GET = requireBoardApi("view", async (_req, ctx) => {
    await tickSafely(ctx.board, ctx.boardSync);
    const latest = await backlogAuditRepository.findLatestByBoard(ctx.board.id);
    const audit = latest
        ? await refreshAuditPullRequest(ctx.board, latest, new Date())
        : null;
    return Response.json({ data: audit ? toBacklogAuditDTO(audit) : null });
});

/**
 * Queues an audit of the backlog on the runner of whoever asked. Without an executor nothing is
 * created: an audit that nobody can run would only block the next one.
 */
export const POST = requireBoardApi("trigger", async (_req, ctx) => {
    const client = getGithubClient();
    if (!client) {
        return githubAppNotConfiguredResponse();
    }
    if (ctx.board.config.backlog.source === "manual") {
        return errorResponse(
            "BOARD_BACKLOG_SOURCE_MANUAL",
            HTTP_STATUS.CONFLICT
        );
    }
    const kitRefusal = await auditKitRefusal(client, ctx.board);
    if (kitRefusal) {
        return kitRefusal;
    }
    const now = new Date();
    const choice = await chooseExecutorFor(
        ctx.profile.id,
        now,
        ctx.board.config.specAuthoring
    );
    if (!choice.ok) {
        const refusal = executorRefusal(choice.refusal);
        return errorResponse(refusal.code, refusal.status);
    }
    const latest = await backlogAuditRepository.findLatestByBoard(ctx.board.id);
    if (latest) {
        await refreshAuditPullRequest(ctx.board, latest, now);
    }
    const started = await startBacklogAudit({
        board: ctx.board,
        by: { userId: ctx.profile.id, login: ctx.member.login },
        now,
    });
    if (!started.ok) {
        return errorResponse(started.code, started.status);
    }
    await pumpBoard(ctx.board, now);
    const stored =
        (await backlogAuditRepository.findById(started.audit.id)) ??
        started.audit;
    return Response.json(
        { data: toBacklogAuditDTO(stored) },
        { status: HTTP_STATUS.CREATED }
    );
});
