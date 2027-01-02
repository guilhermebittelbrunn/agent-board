import {
    type BoardConfig,
    DEFAULT_PROTECTED_BRANCHES,
    type RunnerJob,
    type StageVerifyGate,
    sandboxAllowedDomains,
    sandboxConfigSchema,
    secretScanConfigSchema,
} from "@repo/kanban-contract";
import type { BoardDTO } from "@repo/sdk/src/types";
import type { DiscoveryRecord } from "@/(shared)/mappers/discovery.mapper";
import type { RepoSetupRecord } from "@/(shared)/mappers/repo-setup.mapper";
import type { RunRecord } from "@/(shared)/mappers/run.mapper";

const sandbox = sandboxConfigSchema.parse(undefined);
const secretScan = secretScanConfigSchema.parse(undefined);

/**
 * Decided once, when a runner takes the run, so the job and the closing of the stage agree even
 * if the board changes meanwhile. With the sandbox on the command would run outside it, over
 * files the session wrote, so it does not run.
 */
export function verifyGateOf(
    run: Pick<RunRecord, "verify">,
    config: Pick<BoardConfig, "sandbox">,
    verifies: boolean
): StageVerifyGate | null {
    if (run.verify === null) {
        return null;
    }
    if (!verifies) {
        return "runner_outdated";
    }
    return config.sandbox.enabled ? "sandbox" : "on";
}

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
        setup: run.setupId,
        cycle: run.cycleId,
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
            ...(run.workBase ? { workBase: run.workBase } : {}),
        },
        ...(run.cycleWork ? { cycleWork: run.cycleWork } : {}),
        protectedBranches: run.workBase
            ? [...board.config.protectedBranches, run.workBase]
            : board.config.protectedBranches,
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
                      reason: run.continuation.reason,
                  },
        verify: run.verifyGate === "on" ? run.verify : null,
    };
}

/** The job of an adaptation run: there is no board, so the repository comes from the setup and the limits are the defaults. */
export function toSetupRunnerJob(
    run: RunRecord,
    setup: Pick<RepoSetupRecord, "id" | "repository" | "options">,
    runToken: string
): RunnerJob {
    const baseBranch = setup.options.baseBranch;
    return {
        runId: run.id,
        kind: "setup",
        boardId: run.boardId,
        cardId: setup.id,
        slug: "",
        stageKey: run.stageKey,
        command: run.command,
        agent: null,
        model: run.model,
        effort: run.effort,
        maxTurns: run.maxTurns,
        branch: run.branch,
        repository: {
            owner: setup.repository.owner,
            name: setup.repository.name,
            baseBranch,
        },
        protectedBranches: [
            ...new Set([...DEFAULT_PROTECTED_BRANCHES, baseBranch]),
        ],
        install: setup.options.install ?? null,
        deadlineAt: run.deadlineAt ?? "",
        runToken,
        cycleId: null,
        discovery: null,
        sandbox: {
            enabled: sandbox.enabled,
            allowedDomains: sandboxAllowedDomains({ sandbox }),
        },
        secretScan: { enabled: secretScan.enabled },
        resume: null,
        verify: null,
    };
}
