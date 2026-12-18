import type {
    AgentCompleteResult,
    AgentContractTool,
    CompleteStageInput,
} from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { completeRepoSetupRun } from "@/(shared)/lib/repo-setup/setup-adaptation";
import { holdRunnersOnUsageLimit } from "@/(shared)/lib/runner/usage-hold";
import type { SetupAgentContext } from "./agent-context";
import type { AgentToolOutcome } from "./agent-tools";

const refuse = (code: string, status: number): AgentToolOutcome => ({
    ok: false,
    code,
    status,
});

/** A setup token only reaches its own setup; the tools name it as the card id. */
export function setupToolScope(
    input: { cardId?: string; stage?: string },
    run: SetupAgentContext["run"]
): "AGENT_CARD_MISMATCH" | "AGENT_STAGE_MISMATCH" | null {
    if (input.cardId !== run.setupId) {
        return "AGENT_CARD_MISMATCH";
    }
    return input.stage === run.stageKey ? null : "AGENT_STAGE_MISMATCH";
}

/** A setup run has no card: `post_update` has nowhere to write and `complete_stage` ends the adaptation. */
export async function callSetupTool(
    tool: AgentContractTool,
    input: unknown,
    ctx: SetupAgentContext
): Promise<AgentToolOutcome> {
    if (tool !== "complete_stage" && tool !== "post_update") {
        return refuse("AGENT_TOOL_NOT_AVAILABLE", HTTP_STATUS.NOT_IMPLEMENTED);
    }
    const scope = setupToolScope(
        input as { cardId?: string; stage?: string },
        ctx.run
    );
    if (scope !== null) {
        return refuse(scope, HTTP_STATUS.FORBIDDEN);
    }
    if (tool === "post_update" || !ctx.run.active) {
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
    const result = await completeRepoSetupRun({
        runId: ctx.run.id,
        outcome: completion.outcome,
        endReason: closing.endReason,
        now: ctx.now,
    });
    return {
        ok: true,
        data: { ignored: result.ignored } satisfies AgentCompleteResult,
    };
}
