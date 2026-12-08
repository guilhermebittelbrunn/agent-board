import type {
    AgentCompleteResult,
    AgentContractTool,
    CompleteStageInput,
} from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { completeBacklogAuditRun } from "@/(shared)/lib/orchestrator/orchestrator";
import { holdRunnersOnUsageLimit } from "@/(shared)/lib/runner/usage-hold";
import type { RunRecord } from "@/(shared)/mappers/run.mapper";
import type { AuditAgentContext } from "./agent-context";
import type { AgentToolOutcome } from "./agent-tools";

const refuse = (code: string, status: number): AgentToolOutcome => ({
    ok: false,
    code,
    status,
});

/** An audit token only ends its own audit; `complete_stage` names it as the card id. */
export function auditToolScope(
    input: { cardId?: string; stage?: string },
    run: Pick<RunRecord, "auditId" | "stageKey">
): "AGENT_CARD_MISMATCH" | "AGENT_STAGE_MISMATCH" | null {
    if (input.cardId !== run.auditId) {
        return "AGENT_CARD_MISMATCH";
    }
    return input.stage === run.stageKey ? null : "AGENT_STAGE_MISMATCH";
}

/** The only agent tool of an audit run is `complete_stage`: the other tools talk about a card. */
export async function callAuditTool(
    tool: AgentContractTool,
    input: unknown,
    ctx: AuditAgentContext
): Promise<AgentToolOutcome> {
    if (tool !== "complete_stage") {
        return refuse("AGENT_TOOL_NOT_AVAILABLE", HTTP_STATUS.NOT_IMPLEMENTED);
    }
    const scope = auditToolScope(
        input as { cardId?: string; stage?: string },
        ctx.run
    );
    if (scope !== null) {
        return refuse(scope, HTTP_STATUS.FORBIDDEN);
    }
    if (!ctx.run.active) {
        return {
            ok: true,
            data: { ignored: true } satisfies AgentCompleteResult,
        };
    }
    const completion = input as CompleteStageInput;
    const closing = await holdRunnersOnUsageLimit({
        userId: ctx.run.triggeredBy.userId,
        runnerExit: completion.runnerExit,
        usageResetAt: completion.usageResetAt,
        now: ctx.now,
    });
    const result = await completeBacklogAuditRun({
        board: ctx.board,
        runId: ctx.run.id,
        outcome: completion.outcome,
        endReason: closing.endReason,
        summary: completion.summary,
        now: ctx.now,
    });
    return {
        ok: true,
        data: { ignored: result.ignored } satisfies AgentCompleteResult,
    };
}
