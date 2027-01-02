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
