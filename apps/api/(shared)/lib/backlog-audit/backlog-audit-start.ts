import { type RunPerson, SPEC_STAGE_KEY } from "@repo/kanban-contract";
import type { BoardDTO } from "@repo/sdk/src/types";
import type { OrchestratorRefusal } from "@/(shared)/lib/orchestrator/decide";
import type { BacklogAuditRecord } from "@/(shared)/mappers/backlog-audit.mapper";
import { runRepository } from "@/(shared)/repositories/run.repository";

export type StartBacklogAuditResult =
    | OrchestratorRefusal
    | { ok: true; audit: BacklogAuditRecord };

/**
 * Queues a backlog audit with the spec writing settings of the board (command, model,
 * executors), as a run that belongs to no card and works on a branch of its own.
 */
export async function startBacklogAudit(input: {
    board: Pick<BoardDTO, "id" | "config">;
    by: RunPerson;
    now?: Date;
}): Promise<StartBacklogAuditResult> {
    const { board, by } = input;
    const settings = board.config.specAuthoring;
    const created = await runRepository.enqueueBacklogAudit({
        audit: { boardId: board.id, requestedBy: by },
        run: {
            boardId: board.id,
            cardId: "",
            slug: "",
            stageKey: SPEC_STAGE_KEY,
            command: settings.command,
            agent: settings.agent ?? null,
            model: settings.model,
            effort: settings.effort,
            maxTurns: board.config.limits.maxTurnsPerStage,
            trigger: "backlog_audit",
            triggeredBy: by,
            cycleId: null,
            requestedExecutor: "local",
            modelOverride: null,
            verify: null,
        },
        now: input.now ?? new Date(),
    });
    return created.ok ? { ok: true, audit: created.audit } : created;
}
