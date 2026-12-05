import type {
    AgentCompleteResult,
    AgentContractTool,
    AgentDiscoveryView,
    CompleteStageInput,
    GetDiscoveryInput,
    ProposeSpecInput,
} from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { addDiscoveryProposal } from "@/(shared)/lib/discovery/discovery-proposals";
import { completeDiscoveryRun } from "@/(shared)/lib/orchestrator/orchestrator";
import { holdRunnersOnUsageLimit } from "@/(shared)/lib/runner/usage-hold";
import type { RunRecord } from "@/(shared)/mappers/run.mapper";
import { discoveryRepository } from "@/(shared)/repositories/discovery.repository";
import type { DiscoveryAgentContext } from "./agent-context";
import type { AgentToolOutcome } from "./agent-tools";

const DISCOVERY_TOOLS: readonly AgentContractTool[] = [
    "get_discovery",
    "propose_spec",
    "complete_stage",
];

export const isDiscoveryTool = (tool: AgentContractTool): boolean =>
    tool === "get_discovery" || tool === "propose_spec";

const refuse = (code: string, status: number): AgentToolOutcome => ({
    ok: false,
    code,
    status,
});

type DiscoveryScopeRefusal =
    | "AGENT_DISCOVERY_MISMATCH"
    | "AGENT_CARD_MISMATCH"
    | "AGENT_STAGE_MISMATCH";

/** A discovery token only reaches its own discovery; `complete_stage` names it as the card id. */
export function discoveryToolScope(
    tool: AgentContractTool,
    input: { discoveryId?: string; cardId?: string; stage?: string },
    run: Pick<RunRecord, "discoveryId" | "stageKey">
): DiscoveryScopeRefusal | null {
    if (tool === "complete_stage") {
        if (input.cardId !== run.discoveryId) {
            return "AGENT_CARD_MISMATCH";
        }
        return input.stage === run.stageKey ? null : "AGENT_STAGE_MISMATCH";
    }
    return input.discoveryId === run.discoveryId
        ? null
        : "AGENT_DISCOVERY_MISMATCH";
}

async function readDiscovery(
    ctx: DiscoveryAgentContext
): Promise<AgentToolOutcome> {
    const { discovery, board, run } = ctx;
    const all = await discoveryRepository.listByBoard(board.id);
    const current = all.find((candidate) => candidate.id === discovery.id);
    const view: AgentDiscoveryView = {
        discovery: {
            id: discovery.id,
            sources: discovery.sources,
            focus: discovery.focus,
            context: discovery.context,
            count: discovery.count,
            webSearch: discovery.sources.includes("web"),
        },
        run: {
            id: run.id,
            command: run.command,
            model: run.model,
            effort: run.effort,
            maxTurns: run.maxTurns,
            deadlineAt: run.deadlineAt,
        },
        repository: {
            owner: board.repository.owner,
            name: board.repository.name,
            baseBranch: board.config.baseBranch,
        },
        proposed: (current ?? discovery).proposals.map(({ slug, title }) => ({
            slug,
            title,
        })),
        decided: all.flatMap((candidate) =>
            candidate.proposals.flatMap((proposal) =>
                proposal.status === "pending"
                    ? []
                    : [
                          {
                              slug: proposal.slug,
                              title: proposal.title,
                              status: proposal.status,
                              reason: proposal.discardReason,
                          },
                      ]
            )
        ),
    };
    return { ok: true, data: view };
}

async function completeStage(
    input: CompleteStageInput,
    ctx: DiscoveryAgentContext
): Promise<AgentToolOutcome> {
    const closing = await holdRunnersOnUsageLimit({
        userId: ctx.run.triggeredBy.userId,
        runnerExit: input.runnerExit,
        usageResetAt: input.usageResetAt,
        now: ctx.now,
    });
    const result = await completeDiscoveryRun({
        board: ctx.board,
        runId: ctx.run.id,
        outcome: input.outcome,
        endReason: closing.endReason,
        summary: input.summary,
        now: ctx.now,
    });
    return {
        ok: true,
        data: { ignored: result.ignored } satisfies AgentCompleteResult,
    };
}

/** The agent tools of a discovery run: the other tools talk about a card, which this run does not have. */
export async function callDiscoveryTool(
    tool: AgentContractTool,
    input: unknown,
    ctx: DiscoveryAgentContext
): Promise<AgentToolOutcome> {
    if (!DISCOVERY_TOOLS.includes(tool)) {
        return refuse("AGENT_TOOL_NOT_AVAILABLE", HTTP_STATUS.NOT_IMPLEMENTED);
    }
    const scope = discoveryToolScope(
        tool,
        input as { discoveryId?: string; cardId?: string; stage?: string },
        ctx.run
    );
    if (scope !== null) {
        return refuse(scope, HTTP_STATUS.FORBIDDEN);
    }
    if (!ctx.run.active) {
        return tool === "complete_stage"
            ? {
                  ok: true,
                  data: { ignored: true } satisfies AgentCompleteResult,
              }
            : refuse("AGENT_RUN_CLOSED", HTTP_STATUS.CONFLICT);
    }
    switch (tool) {
        case "get_discovery":
            return await readDiscovery(ctx);
        case "propose_spec": {
            const proposal = input as ProposeSpecInput;
            return await addDiscoveryProposal(
                (input as GetDiscoveryInput).discoveryId,
                proposal,
                ctx.now
            );
        }
        default:
            return await completeStage(input as CompleteStageInput, ctx);
    }
}
