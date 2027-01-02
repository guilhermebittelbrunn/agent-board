import { z } from "zod";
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
