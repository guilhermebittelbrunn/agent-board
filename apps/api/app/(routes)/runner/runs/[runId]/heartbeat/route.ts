import type {
    RunnerHeartbeatResult,
    RunnerLiveMessage,
} from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { parseRequestJson } from "@/(shared)/lib/parse-request-json";
import { requireRunnerApi } from "@/(shared)/lib/runner/runner-guard";
import type { RunRecord } from "@/(shared)/mappers/run.mapper";
import { cardEventRepository } from "@/(shared)/repositories/card-event.repository";
import { runnerRepository } from "@/(shared)/repositories/runner.repository";
import { parseRunnerHeartbeat } from "@/(shared)/validation/runner.schema";

type RunRouteParams = { runId: string };

async function liveMessagesOf(run: RunRecord): Promise<RunnerLiveMessage[]> {
    if (!(run.active && run.pendingMessages.length > 0)) {
        return [];
    }
    const comments = await cardEventRepository.listPendingComments(
        run.id,
        run.pendingMessages
    );
    return comments.map((comment) => ({
        eventId: comment.id,
        author: {
            login:
                comment.author.kind === "person"
                    ? comment.author.login
                    : comment.author.name,
        },
        at: comment.createdAt,
        text: comment.markdown,
    }));
}

/**
 * The board never opens a connection to a runner: `active: false` here is how a stop on the
 * board reaches the machine.
 */
export const POST = requireRunnerApi<RunRouteParams>(async (req, ctx) => {
    const body = await parseRequestJson(req);
    if (!body.ok) {
        return body.response;
    }
    const parsed = parseRunnerHeartbeat(body.value);
    if (!parsed.ok) {
        return parsed.response;
    }
    const checked = await runnerRepository.recordTurns(
        ctx.runner,
        ctx.params.runId,
        {
            turns: parsed.value.turns,
            permissionDenials: parsed.value.permissionDenials,
            session: parsed.value.session,
            delivered: parsed.value.delivered,
        },
        ctx.now
    );
    if (!checked.ok) {
        return Response.json(
            { error: { code: checked.code } },
            { status: HTTP_STATUS.FORBIDDEN }
        );
    }
    const messages = await liveMessagesOf(checked.run);
    const data: RunnerHeartbeatResult = {
        active: checked.run.active,
        ...(messages.length > 0 ? { messages } : {}),
        ...(typeof checked.sessionSeq === "number"
            ? { sessionSeq: checked.sessionSeq }
            : {}),
    };
    return Response.json({ data });
});
