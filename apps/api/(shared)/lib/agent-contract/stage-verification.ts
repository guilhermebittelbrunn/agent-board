import {
    findStageConfig,
    type StageOutcome,
    type StageVerificationReport,
} from "@repo/kanban-contract";
import type { AgentEventInput } from "@/(shared)/lib/card-events";
import type { RunRecord } from "@/(shared)/mappers/run.mapper";
import type { AgentContext } from "./agent-context";

type CompleteStageEvent = Extract<AgentEventInput, { tool: "complete_stage" }>;

const NOTE =
    "**O runner mediu a verificação da etapa e ela falhou duas vezes.** O board não aceitou o sucesso informado pelo agente. O texto dele segue abaixo.";

/**
 * The success the agent sent for a stage whose verification used up its failures. The verdict
 * badge it sent goes away, so the card does not show an approval the board refused.
 */
export const asFailedVerification = (
    event: CompleteStageEvent,
    ctx: AgentContext
): CompleteStageEvent => ({
    ...event,
    input: {
        ...event.input,
        outcome:
            findStageConfig(ctx.board.config, ctx.run.stageKey)?.onRework ===
            undefined
                ? "failed"
                : "needs_rework",
        result: undefined,
        summary: `${NOTE}\n\n${event.input.summary}`,
    },
});

/** `outcome` is what the stage closes with: only a success without a measurement needs a reason. */
export function verificationReportOf(
    run: Pick<RunRecord, "verify" | "verifyGate" | "verification">,
    outcome: StageOutcome
): StageVerificationReport | null {
    if (run.verify === null) {
        return null;
    }
    const { command } = run.verify;
    if (run.verification !== null) {
        return { measured: true, command, ...run.verification };
    }
    if (outcome !== "success" || run.verifyGate === "on") {
        return null;
    }
    return { measured: false, command, reason: run.verifyGate ?? "no_runner" };
}
