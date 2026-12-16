import { type RunnerJob, sandboxAllowedDomains } from "@repo/kanban-contract";
import type { BoardDTO } from "@repo/sdk/src/types";
import type { DiscoveryRecord } from "@/(shared)/mappers/discovery.mapper";
import type { RunRecord } from "@/(shared)/mappers/run.mapper";

export function toRunnerJob(
    run: RunRecord,
    board: Pick<BoardDTO, "repository" | "config">,
    runToken: string,
    discovery: Pick<DiscoveryRecord, "sources"> | null = null
): RunnerJob {
    const isDiscovery = run.kind === "discovery";
    const target = {
        discovery: run.discoveryId,
        audit: run.auditId,
        card: run.cardId,
    }[run.kind];
    return {
        runId: run.id,
        kind: run.kind,
        boardId: run.boardId,
        cardId: target ?? "",
        slug: run.kind === "card" ? run.slug : "",
        stageKey: run.stageKey,
        command: run.command,
        agent: run.agent,
        model: run.model,
        effort: run.effort,
        maxTurns: run.maxTurns,
        branch: run.branch,
        repository: {
            owner: board.repository.owner,
            name: board.repository.name,
            baseBranch: board.config.baseBranch,
        },
        protectedBranches: board.config.protectedBranches,
        install: board.config.environment.install ?? null,
        deadlineAt: run.deadlineAt ?? "",
        runToken,
        cycleId: run.cycleId,
        discovery: isDiscovery
            ? { webSearch: discovery?.sources.includes("web") ?? false }
            : null,
        sandbox: {
            enabled: board.config.sandbox.enabled,
            allowedDomains: sandboxAllowedDomains(board.config),
        },
        secretScan: { enabled: board.config.secretScan.enabled },
        resume:
            run.continuation === null
                ? null
                : {
                      sessionId: run.continuation.sessionId,
                      worktreeId: run.continuation.worktreeId,
                  },
    };
}
