import { z } from "zod";

const SLASH_COMMAND = /^\/[a-z][a-z0-9-]*$/;
const STAGE_KEY = /^[a-z][a-z0-9-]*$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const SLUG_PLACEHOLDER = "{slug}";
const DEFAULT_MAX_REWORK_LOOPS = 2;
const MAX_REWORK_LOOPS = 5;
export const DEFAULT_MAX_STAGE_RETRIES = 2;
export const MAX_STAGE_RETRIES = 3;
export const DEFAULT_MAX_TURNS_PER_STAGE = 200;
export const DEFAULT_STAGE_TIMEOUT_MINUTES = 45;
export const MIN_STAGE_TIMEOUT_MINUTES = 5;
export const MAX_STAGE_TIMEOUT_MINUTES = 240;
export const DEFAULT_PR_COMMENT_RUNS_PER_HOUR = 3;
export const MAX_PR_COMMENT_RUNS_PER_HOUR = 20;
export const DEFAULT_CHECK_FIX_RUNS_PER_PR = 2;
export const MAX_CHECK_FIX_RUNS_PER_PR = 5;

export const DEFAULT_PROTECTED_BRANCHES = [
    "main",
    "master",
    "production",
    "production-backup",
] as const;

export const MAX_SANDBOX_DOMAINS = 50;
/** A host, a `*.` wildcard or a host with port: what the Claude Code sandbox takes, without scheme or path. */
export const SANDBOX_DOMAIN = /^(\*\.)?[a-z0-9-]+(\.[a-z0-9-]+)*(:\d{1,5})?$/i;
/** What every sandboxed session reaches: GitHub for git and gh, and the npm registry for installs. */
export const SANDBOX_BASE_DOMAINS = [
    "github.com",
    "api.github.com",
    "codeload.github.com",
    "*.githubusercontent.com",
    "registry.npmjs.org",
] as const;

export const sandboxConfigSchema = z
    .object({
        enabled: z.boolean().default(false),
        allowedDomains: z
            .array(z.string().regex(SANDBOX_DOMAIN))
            .max(MAX_SANDBOX_DOMAINS)
            .default([]),
    })
    .prefault({});

export const discardConfigSchema = z
    .object({
        byAgent: z.boolean().default(false),
        via: z.string().regex(STAGE_KEY).optional(),
    })
    .prefault({});

export const FLOW_ORDERS = ["sequential", "free"] as const;
export type FlowOrder = (typeof FLOW_ORDERS)[number];

export const flowConfigSchema = z
    .object({
        order: z.enum(FLOW_ORDERS).default("sequential"),
    })
    .prefault({});

export const secretScanConfigSchema = z
    .object({
        enabled: z.boolean().default(true),
    })
    .prefault({});

export const DEFAULT_IMAGE_RETENTION_DAYS = 90;
export const MAX_IMAGE_RETENTION_DAYS = 3650;

export const retentionConfigSchema = z
    .object({
        imageDays: z
            .number()
            .int()
            .min(0)
            .max(MAX_IMAGE_RETENTION_DAYS)
            .default(DEFAULT_IMAGE_RETENTION_DAYS),
    })
    .prefault({});

export const modelAliasSchema = z.enum(["opus", "sonnet", "haiku"]);
export const effortSchema = z.enum(["low", "medium", "high", "xhigh", "max"]);
export const runnerKindSchema = z.enum(["local", "cloud", "github-actions"]);
export const stageApprovalSchema = z.enum(["none", "optional", "required"]);

/** The stage that writes a spec in the Drafts column; no `stages[]` entry may take this key. */
export const SPEC_STAGE_KEY = "spec";

export const specAuthoringConfigSchema = z
    .object({
        command: z.string().regex(SLASH_COMMAND).default("/spec"),
        agent: z.string().min(1).default("estrategista-produto"),
        model: modelAliasSchema.default("opus"),
        effort: effortSchema.default("high"),
        runners: z.array(runnerKindSchema).min(1).default(["local", "cloud"]),
        path: z
            .string()
            .includes(SLUG_PLACEHOLDER)
            .default(`specs/features/${SLUG_PLACEHOLDER}.md`),
    })
    .prefault({});

export const PULL_REQUEST_MERGE_METHODS = [
    "merge",
    "squash",
    "rebase",
] as const;
export type PullRequestMergeMethod =
    (typeof PULL_REQUEST_MERGE_METHODS)[number];

/** The stage that has it is the one where the board opens the card's pull request. */
export const stagePullRequestSchema = z.object({
    draft: z.boolean().default(true),
    mergeMethod: z.enum(PULL_REQUEST_MERGE_METHODS).default("merge"),
    /** The board runs the stage's `onConflict` by itself when the pull request conflicts with the base. */
    autoResolveConflicts: z.boolean().default(true),
    /** `false` lets the board merge a pull request whose head has no check at all; a failing or running check still blocks it. */
    requireChecks: z.boolean().default(true),
});

export const MAX_VERIFY_COMMAND_LENGTH = 500;
export const MAX_VERIFY_TIMEOUT_MINUTES = 60;
const DEFAULT_VERIFY_TIMEOUT_MINUTES = 10;

/** The runner runs it before a success of the stage counts; exit code 0 accepts it. */
export const stageVerifySchema = z.object({
    command: z.string().trim().min(1).max(MAX_VERIFY_COMMAND_LENGTH),
    timeoutMinutes: z
        .number()
        .int()
        .min(1)
        .max(MAX_VERIFY_TIMEOUT_MINUTES)
        .default(DEFAULT_VERIFY_TIMEOUT_MINUTES),
});
export type StageVerify = z.infer<typeof stageVerifySchema>;

export const stageConfigSchema = z.object({
    key: z.string().regex(STAGE_KEY),
    column: z.string().min(1),
    command: z.string().regex(SLASH_COMMAND),
    agent: z.string().min(1).optional(),
    model: modelAliasSchema.default("sonnet"),
    effort: effortSchema.default("medium"),
    runners: z.array(runnerKindSchema).min(1).default(["local", "cloud"]),
    approval: stageApprovalSchema.default("none"),
    onRework: z.string().regex(STAGE_KEY).optional(),
    onPrComment: z.string().regex(SLASH_COMMAND).optional(),
    onConflict: z.string().regex(SLASH_COMMAND).optional(),
    onChecksFailed: z.string().regex(SLASH_COMMAND).optional(),
    pullRequest: stagePullRequestSchema.optional(),
    verify: stageVerifySchema.optional(),
});

type StageInput = z.infer<typeof stageConfigSchema>;

function refineDiscardVia(
    via: string | undefined,
    stageKeys: string[],
    ctx: z.RefinementCtx
): void {
    if (via === undefined || stageKeys.includes(via)) {
        return;
    }
    ctx.addIssue({
        code: "custom",
        message: `discard.via "${via}" is not a stage`,
        path: ["discard", "via"],
        params: { rule: "discard_via_invalid", target: via },
    });
}

// A merge takes the card straight to Done, so no stage may come after the pull request one.
function refinePullRequestStage(
    stages: StageInput[],
    ctx: z.RefinementCtx
): void {
    const pullRequestStages = [...stages.entries()].filter(
        ([, stage]) => stage.pullRequest !== undefined
    );
    for (const [position, [index, stage]] of pullRequestStages.entries()) {
        if (position > 0) {
            ctx.addIssue({
                code: "custom",
                message: `Only one stage may open the pull request ("${stage.key}")`,
                path: ["stages", index, "pullRequest"],
                params: {
                    rule: "pull_request_stage_duplicated",
                    stageColumn: stage.column,
                },
            });
        } else if (index !== stages.length - 1) {
            ctx.addIssue({
                code: "custom",
                message: `The pull request stage "${stage.key}" must be the last one`,
                path: ["stages", index, "pullRequest"],
                params: {
                    rule: "pull_request_stage_not_last",
                    stageColumn: stage.column,
                },
            });
        }
    }
}

export const boardConfigSchema = z
    .object({
        version: z.literal(1),
        name: z.string().min(1),
        baseBranch: z.string().min(1).default("main"),
        protectedBranches: z
            .array(z.string().min(1))
            .min(1)
            .default([...DEFAULT_PROTECTED_BRANCHES]),
        branchPattern: z
            .string()
            .includes(SLUG_PLACEHOLDER)
            .default(`feat/${SLUG_PLACEHOLDER}`),
        backlog: z
            .object({
                source: z.enum(["specs", "manual"]).default("specs"),
                index: z.string().min(1).default("specs/BACKLOG.md"),
                readyStatus: z.string().min(1).default("approved"),
                approvableStatus: z.string().min(1).default("proposed"),
                doneStatus: z.string().min(1).default("done"),
                deliveredStatus: z.string().min(1).default("done"),
            })
            .prefault({}),
        featuresDir: z.string().min(1).default("docs/features"),
        stages: z.array(stageConfigSchema).min(1),
        specAuthoring: specAuthoringConfigSchema,
        limits: z
            .object({
                maxReworkLoops: z
                    .number()
                    .int()
                    .min(0)
                    .max(MAX_REWORK_LOOPS)
                    .default(DEFAULT_MAX_REWORK_LOOPS),
                maxStageRetries: z
                    .number()
                    .int()
                    .min(0)
                    .max(MAX_STAGE_RETRIES)
                    .default(DEFAULT_MAX_STAGE_RETRIES),
                maxTurnsPerStage: z
                    .number()
                    .int()
                    .positive()
                    .default(DEFAULT_MAX_TURNS_PER_STAGE),
                stageTimeoutMinutes: z
                    .number()
                    .int()
                    .min(MIN_STAGE_TIMEOUT_MINUTES)
                    .max(MAX_STAGE_TIMEOUT_MINUTES)
                    .default(DEFAULT_STAGE_TIMEOUT_MINUTES),
                maxPrCommentRunsPerHour: z
                    .number()
                    .int()
                    .min(0)
                    .max(MAX_PR_COMMENT_RUNS_PER_HOUR)
                    .default(DEFAULT_PR_COMMENT_RUNS_PER_HOUR),
                maxCheckFixRunsPerPr: z
                    .number()
                    .int()
                    .min(0)
                    .max(MAX_CHECK_FIX_RUNS_PER_PR)
                    .default(DEFAULT_CHECK_FIX_RUNS_PER_PR),
            })
            .prefault({}),
        environment: z
            .object({
                install: z.string().min(1).optional(),
                setupScript: z.string().min(1).optional(),
            })
            .prefault({}),
        sandbox: sandboxConfigSchema,
        discard: discardConfigSchema,
        flow: flowConfigSchema,
        secretScan: secretScanConfigSchema,
        retention: retentionConfigSchema,
    })
    .superRefine((config, ctx) => {
        const stageKeys = config.stages.map((stage) => stage.key);

        for (const [index, key] of stageKeys.entries()) {
            if (stageKeys.indexOf(key) !== index) {
                ctx.addIssue({
                    code: "custom",
                    message: `Duplicated stage key "${key}"`,
                    path: ["stages", index, "key"],
                    params: { rule: "stage_key_duplicated", key },
                });
            }
        }

        for (const [index, key] of stageKeys.entries()) {
            if (key === SPEC_STAGE_KEY) {
                ctx.addIssue({
                    code: "custom",
                    message: `Stage key "${key}" is reserved for spec authoring`,
                    path: ["stages", index, "key"],
                    params: { rule: "stage_key_reserved", key },
                });
            }
        }

        for (const [index, stage] of config.stages.entries()) {
            if (stage.onRework === undefined) {
                continue;
            }
            const target = stageKeys.indexOf(stage.onRework);
            if (target === -1 || target >= index) {
                ctx.addIssue({
                    code: "custom",
                    message: `onRework of "${stage.key}" must point to an earlier stage`,
                    path: ["stages", index, "onRework"],
                    params: {
                        rule: "rework_target_invalid",
                        stageColumn: stage.column,
                        target: stage.onRework,
                        suggestion: config.stages[index - 1]?.key ?? null,
                    },
                });
            }
        }

        refinePullRequestStage(config.stages, ctx);

        refineDiscardVia(config.discard.via, stageKeys, ctx);

        // Agents never commit on the base branch, so it has to be protected too.
        if (!config.protectedBranches.includes(config.baseBranch)) {
            ctx.addIssue({
                code: "custom",
                message: `baseBranch "${config.baseBranch}" must be listed in protectedBranches`,
                path: ["baseBranch"],
                params: {
                    rule: "base_branch_unprotected",
                    baseBranch: config.baseBranch,
                },
            });
        }
    });

export type RunnerKind = z.infer<typeof runnerKindSchema>;
export type StageConfig = z.infer<typeof stageConfigSchema>;
export type BoardConfig = z.infer<typeof boardConfigSchema>;
export type SpecAuthoringConfig = z.infer<typeof specAuthoringConfigSchema>;

export function findPullRequestStage(
    config: Pick<BoardConfig, "stages">
): StageConfig | undefined {
    return config.stages.find((stage) => stage.pullRequest !== undefined);
}

/** A stored config the schema no longer accepts may lack the field; the default stands in. */
export function pullRequestRequiresChecks(
    config: Pick<BoardConfig, "stages">
): boolean {
    return findPullRequestStage(config)?.pullRequest?.requireChecks ?? true;
}

/** A stored config the schema no longer accepts may lack the block; the default stands in. */
export function imageRetentionDays(
    config: Pick<BoardConfig, "retention">
): number {
    return config.retention?.imageDays ?? DEFAULT_IMAGE_RETENTION_DAYS;
}

/** The stage that records a discard, `undefined` without `discard.via` or when the stage left the board. */
export function findDiscardStage(
    config: Pick<BoardConfig, "stages" | "discard">
): StageConfig | undefined {
    const { via } = config.discard;
    return via === undefined
        ? undefined
        : config.stages.find((stage) => stage.key === via);
}

export function sandboxAllowedDomains(
    config: Pick<BoardConfig, "sandbox">
): string[] {
    return [
        ...new Set([...SANDBOX_BASE_DOMAINS, ...config.sandbox.allowedDomains]),
    ];
}

export function parseBoardConfig(input: unknown) {
    return boardConfigSchema.safeParse(input);
}

export function isValidSlug(slug: string): boolean {
    return SLUG.test(slug);
}

export function resolveBranchName(config: BoardConfig, slug: string): string {
    if (!isValidSlug(slug)) {
        throw new Error(`Invalid card slug "${slug}"`);
    }
    const branch = config.branchPattern.replaceAll(SLUG_PLACEHOLDER, slug);
    if (config.protectedBranches.includes(branch)) {
        throw new Error(`Branch "${branch}" is protected`);
    }
    return branch;
}
