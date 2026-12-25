import {
    type CreateDiscoveryInput,
    type RunPerson,
    SPEC_STAGE_KEY,
} from "@repo/kanban-contract";
import type { BoardDTO } from "@repo/sdk/src/types";
import type { OrchestratorRefusal } from "@/(shared)/lib/orchestrator/decide";
import type { DiscoveryRecord } from "@/(shared)/mappers/discovery.mapper";
import { runRepository } from "@/(shared)/repositories/run.repository";

export type StartDiscoveryResult =
    | OrchestratorRefusal
    | { ok: true; discovery: DiscoveryRecord };

/**
 * Queues a discovery with the spec writing settings of the board (command, model, executors),
 * as a run that belongs to no card. The branch name is a label only: the runner works on a
 * detached copy of the base branch and never pushes it.
 */
export async function startDiscovery(input: {
    board: Pick<BoardDTO, "id" | "config">;
    params: CreateDiscoveryInput;
    by: RunPerson;
    now?: Date;
}): Promise<StartDiscoveryResult> {
    const { board, params, by } = input;
    const settings = board.config.specAuthoring;
    const created = await runRepository.enqueueDiscovery({
        discovery: {
            boardId: board.id,
            sources: params.sources,
            focus: params.focus,
            context: params.context,
            count: params.count,
            requestedExecutor: params.requestedExecutor,
            requestedBy: by,
        },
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
            trigger: "discovery",
            triggeredBy: by,
            cycleId: null,
            requestedExecutor: params.requestedExecutor,
            modelOverride: null,
            verify: null,
        },
        now: input.now ?? new Date(),
    });
    return created.ok ? { ok: true, discovery: created.discovery } : created;
}
