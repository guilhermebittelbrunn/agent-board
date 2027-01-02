import { z } from "zod";
import type { CycleStatus } from "./cycle";
import type { CycleBranch, CycleIntegration } from "./cycleBranch";
import { stageVerificationSchema } from "./stageVerification";

/** The underscore is outside the format `board.yml` accepts, so no stage of a repository can take this key. */
export const CYCLE_WORK_STAGE_KEY = "cycle_work";
export const MAX_CYCLE_CHANGED_FILES = 300;
export const MAX_CYCLE_CONFLICT_FILES = 50;
const MAX_CYCLE_ERROR_MESSAGE = 500;
const MAX_REF_LENGTH = 200;
const MAX_PATH_LENGTH = 500;
const MAX_SHAS = 100;

const ref = z
    .string()
    .max(MAX_REF_LENGTH)
    .regex(/^(?![-/])(?!.*\.\.)[A-Za-z0-9._/-]+(?<!\/)(?<!\.lock)$/);
const sha = z.string().regex(/^[0-9a-f]{40}$/);
const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const files = (max: number) =>
    z.array(z.string().max(MAX_PATH_LENGTH)).max(max);

export const CYCLE_SESSION_REASONS = [
    "conflict",
    "gate",
    "pr_conflict",
    "pr_checks",
    "pr_comment",
] as const;
export type CycleSessionReason = (typeof CYCLE_SESSION_REASONS)[number];

export const cycleWorkOpSchema = z.discriminatedUnion("op", [
    z.object({
        op: z.literal("integrate"),
        slug,
        taskBranch: ref,
        cycleBranch: ref,
    }),
    z.object({ op: z.literal("finish"), cycleBranch: ref, base: ref }),
    z.object({
        op: z.literal("withdraw"),
        cycleBranch: ref,
        slugs: z.array(slug).min(1),
        /** Already in the order they are reverted, newest first. */
        shas: z.array(sha).min(1).max(MAX_SHAS),
    }),
    z.object({
        op: z.literal("revert"),
        slug,
        sha,
        base: ref,
        newBranch: ref,
    }),
    z.object({
        op: z.literal("transplant"),
        slug,
        base: ref,
        newBranch: ref,
        source: z.discriminatedUnion("kind", [
            z.object({
                kind: z.literal("merges"),
                shas: z.array(sha).min(1).max(MAX_SHAS),
            }),
            z.object({ kind: z.literal("branch"), from: ref, branch: ref }),
        ]),
    }),
    z.object({
        op: z.literal("session"),
        cycleBranch: ref,
        base: ref,
        reason: z.enum(CYCLE_SESSION_REASONS),
        command: z.string().regex(/^\/[a-z][a-z0-9-]*$/),
    }),
]);
export type CycleWorkOp = z.infer<typeof cycleWorkOpSchema>;

/** What the runner reports for an operation it runs without a session. */
export const cycleWorkResultSchema = z.discriminatedUnion("status", [
    z.object({
        status: z.literal("ready"),
        headSha: sha,
        baseSha: sha,
        files: files(MAX_CYCLE_CHANGED_FILES),
        verification: stageVerificationSchema.nullable(),
    }),
    z.object({
        status: z.literal("conflict"),
        files: files(MAX_CYCLE_CONFLICT_FILES),
    }),
    z.object({
        status: z.literal("gate_failed"),
        verification: stageVerificationSchema,
    }),
    /** The branch moved while it was being pushed. */
    z.object({ status: z.literal("stale") }),
    z.object({
        status: z.literal("error"),
        message: z.string().max(MAX_CYCLE_ERROR_MESSAGE),
    }),
]);
export type CycleWorkResult = z.infer<typeof cycleWorkResultSchema>;

export type CycleNextWork =
    | { kind: "none" }
    | { kind: "integrate"; slug: string }
    | { kind: "finish" };

type CycleWorkInput = {
    status: CycleStatus;
    branch?: Pick<CycleBranch, "phase" | "activeRunId"> | null;
    items: readonly {
        slug: string;
        integration?: Pick<CycleIntegration, "step" | "queuedAt"> | null;
    }[];
};

const NOTHING: CycleNextWork = { kind: "none" };

/**
 * The next thing the cycle branch itself needs, one run at a time. A task being fixed keeps its
 * place: integrating another one would move the head and force a new measurement.
 */
export function nextCycleWork(cycle: CycleWorkInput): CycleNextWork {
    const { branch } = cycle;
    if (!branch || branch.activeRunId !== null || cycle.status === "paused") {
        return NOTHING;
    }
    const queue = cycle.items
        .flatMap((item) =>
            item.integration ? [{ slug: item.slug, ...item.integration }] : []
        )
        .sort((left, right) => left.queuedAt.localeCompare(right.queuedAt));
    if (queue.some((item) => item.step === "fixing")) {
        return NOTHING;
    }
    // A `measuring` item with no live run lost its run, so it goes first.
    const head = queue.find((item) => item.step === "measuring") ?? queue[0];
    if (head) {
        return { kind: "integrate", slug: head.slug };
    }
    return branch.phase === "finishing" ? { kind: "finish" } : NOTHING;
}

export const MAX_CYCLE_CONFLICT_RUNS = 2;
export const MAX_CYCLE_GATE_FAILURES = 2;

export type CycleIntegrationLeaveCode =
    | "CYCLE_ITEM_CONFLICT"
    | "CYCLE_ITEM_GATE_FAILED"
    | "CYCLE_ITEM_PULL_REQUEST_FAILED";

export type CycleIntegrationVerdict =
    | { kind: "merge"; headSha: string; cycleSha: string; files: string[] }
    | { kind: "requeue"; integration: CycleIntegration }
    | { kind: "fix"; command: string; integration: CycleIntegration }
    | { kind: "leave"; code: CycleIntegrationLeaveCode };

/**
 * What a measured integration means for the task. `commands` come from the pull request stage; a
 * task keeps its place in the queue while it is measured again or fixed.
 */
export function integrationVerdict(
    integration: CycleIntegration,
    result: CycleWorkResult,
    commands: { onConflict?: string; onChecksFailed?: string }
): CycleIntegrationVerdict {
    if (result.status === "ready") {
        return {
            kind: "merge",
            headSha: result.headSha,
            cycleSha: result.baseSha,
            files: result.files,
        };
    }
    if (result.status === "stale") {
        return {
            kind: "requeue",
            integration: { ...integration, step: "queued" },
        };
    }
    if (result.status === "error") {
        return { kind: "leave", code: "CYCLE_ITEM_PULL_REQUEST_FAILED" };
    }
    if (result.status === "conflict") {
        const command = commands.onConflict;
        return command && integration.conflictRuns < MAX_CYCLE_CONFLICT_RUNS
            ? {
                  kind: "fix",
                  command,
                  integration: {
                      ...integration,
                      step: "fixing",
                      conflictRuns: integration.conflictRuns + 1,
                  },
              }
            : { kind: "leave", code: "CYCLE_ITEM_CONFLICT" };
    }
    const command = commands.onChecksFailed;
    const gateFailures = integration.gateFailures + 1;
    return command && gateFailures < MAX_CYCLE_GATE_FAILURES
        ? {
              kind: "fix",
              command,
              integration: { ...integration, step: "fixing", gateFailures },
          }
        : { kind: "leave", code: "CYCLE_ITEM_GATE_FAILED" };
}
