import {
    type BoardConfig,
    findPullRequestStage,
    type StageVerify,
} from "./boardConfig";
import type { DeliveryRevert } from "./deliveryRevert";
import type { CardPullRequest } from "./pullRequest";

export const CYCLE_BRANCH_PREFIX = "cycle/";
export const MAX_CYCLE_BRANCH_LOG = 50;
const ISO_DAY_LENGTH = 10;
const SHORT_ID_LENGTH = 6;

export const CYCLE_BRANCH_PHASES = [
    "active",
    "finishing",
    "ready",
    "pull_request",
    "merged",
    "discarding",
    "discarded",
] as const;
export type CycleBranchPhase = (typeof CYCLE_BRANCH_PHASES)[number];

/** One integration of a task: its own pull request and the merge commit it left on the cycle branch. */
export type CycleMerge = { number: number; sha: string };

/** What a person asked for and has not run yet. */
export type CycleBranchRequest = {
    kind: "finish" | "withdraw" | "discard";
    slugs: string[];
    by: string;
    at: string;
};

export type CycleBranchLogEntry = {
    kind: string;
    params: Record<string, string | number>;
    at: string;
};

export type CycleBranch = {
    name: string;
    phase: CycleBranchPhase;
    /** At most one run of the cycle itself is alive at a time. */
    activeRunId: string | null;
    request: CycleBranchRequest | null;
    /** Failed checks of the finished branch; back to zero when its head moves. */
    gateFailures: number;
    conflictRuns: number;
    pullRequest: CardPullRequest | null;
    error: { code: string; at: string; slugs: string[] } | null;
    /** `null` before the merge, `false` after a squash or rebase, when one task cannot be reverted alone. */
    isolatedRevert: boolean | null;
    revert: DeliveryRevert | null;
    log: CycleBranchLogEntry[];
};

/** Deterministic, so creating the ref again after a lost write finds the same branch. */
export const cycleBranchName = (cycleId: string, createdAt: string): string =>
    `${CYCLE_BRANCH_PREFIX}${createdAt.slice(0, ISO_DAY_LENGTH)}-${cycleId.slice(0, SHORT_ID_LENGTH)}`;

/** A single task, or a board without a pull request stage, keeps one branch and one pull request per card. */
export const usesCycleBranch = (
    config: Pick<BoardConfig, "stages">,
    taskCount: number
): boolean => taskCount > 1 && findPullRequestStage(config) !== undefined;

export type CycleGate =
    | { kind: "on"; stageKey: string; verify: StageVerify }
    | { kind: "off"; reason: "no_verify" | "sandbox" };

/** The last stage with a `verify`; with the sandbox on there is no measurement, as in the rest of the board. */
export function cycleGateOf(
    config: Pick<BoardConfig, "stages" | "sandbox">
): CycleGate {
    const stage = [...config.stages]
        .reverse()
        .find((entry) => entry.verify !== undefined);
    if (stage?.verify === undefined) {
        return { kind: "off", reason: "no_verify" };
    }
    return config.sandbox.enabled
        ? { kind: "off", reason: "sandbox" }
        : { kind: "on", stageKey: stage.key, verify: stage.verify };
}

export const CYCLE_WORK_STATES = [
    "working",
    "integrated",
    "left",
    "withdrawn",
    "delivered",
    "reverted",
] as const;
export type CycleWorkState = (typeof CYCLE_WORK_STATES)[number];

/** What a card keeps about the cycle branch it was built in; it outlives the cycle. */
export type CardCycleWork = {
    cycleId: string;
    branch: string;
    state: CycleWorkState;
    merges: CycleMerge[];
    /** Commits on the cycle branch that took the task out of it. */
    reverts: string[];
    deliveredAt: string | null;
    /** Reverts the task branch has to undo before it is worked on again. */
    reapply: string[];
};

export const CYCLE_INTEGRATION_STEPS = [
    "queued",
    "measuring",
    "fixing",
] as const;
export type CycleIntegrationStep = (typeof CYCLE_INTEGRATION_STEPS)[number];

export type CycleIntegration = {
    step: CycleIntegrationStep;
    /** Place in the integration queue. */
    queuedAt: string;
    gateFailures: number;
    conflictRuns: number;
    headSha: string | null;
    cycleSha: string | null;
    error: string | null;
};

/** What an item of a cycle with its own branch adds to the item. */
export type CycleItemProgress = {
    dependsOn: string[];
    files: string[];
    merges: CycleMerge[];
    reverts: string[];
    integration: CycleIntegration | null;
    /** An integrated task that went back to a stage. */
    redo: "working" | "integrating" | null;
};

export const CYCLE_START_MODES = ["now", "queue"] as const;
export type CycleStartMode = (typeof CYCLE_START_MODES)[number];

const ON_THE_CYCLE_BRANCH: ReadonlySet<CycleWorkState> = new Set([
    "working",
    "integrated",
    "left",
    "withdrawn",
]);

/** Already merged into the cycle branch: only taking it out of the cycle can move it. */
export const isIntegratedInCycle = (card: {
    cycleWork?: Pick<CardCycleWork, "state"> | null;
}): boolean => card.cycleWork?.state === "integrated";

/** The backlog sync only sees the spec archived once the cycle branch reaches the configured one. */
export const isOnACycleBranch = (card: {
    cycleWork?: Pick<CardCycleWork, "state"> | null;
}): boolean => card.cycleWork?.state === "working" || isIntegratedInCycle(card);

/** The base the card's branch is born from and compared with; `null` means the configured one. */
export const workBaseOf = (card: {
    cycleWork?: Pick<CardCycleWork, "branch" | "state"> | null;
}): string | null =>
    card.cycleWork && ON_THE_CYCLE_BRANCH.has(card.cycleWork.state)
        ? card.cycleWork.branch
        : null;
