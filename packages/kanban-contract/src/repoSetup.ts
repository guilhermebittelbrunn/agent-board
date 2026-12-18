import { z } from "zod";
import {
    effortSchema,
    modelAliasSchema,
    SLUG_PLACEHOLDER,
    stageApprovalSchema,
} from "./boardConfig";
import type { BoardModeSection } from "./repoSetupMerge";

export const REPO_SETUP_BRANCH = "chore/agent-board-setup";
export const REPO_SETUP_STATUSES = [
    "writing",
    "adapting",
    "checking",
    "ready",
    "merged",
    "check_failed",
    "failed",
    "closed",
] as const;
export type RepoSetupStatus = (typeof REPO_SETUP_STATUSES)[number];

export const ACTIVE_REPO_SETUP_STATUSES: readonly RepoSetupStatus[] = [
    "writing",
    "adapting",
    "checking",
    "ready",
];

export const REPO_SETUP_STEPS = [
    "base",
    "pipeline",
    "skills",
    "commit",
    "branch",
    "pullRequest",
    "check",
] as const;
export type RepoSetupStep = (typeof REPO_SETUP_STEPS)[number];

export const REPO_SETUP_FAILURE_CODES = [
    "REPO_SETUP_BRANCH_EXISTS",
    "REPO_SETUP_SKILL_UNAVAILABLE",
    "REPO_SETUP_ADAPTATION_FAILED",
    "GITHUB_RATE_LIMITED",
    "GITHUB_UNAVAILABLE",
] as const;
export type RepoSetupFailureCode = (typeof REPO_SETUP_FAILURE_CODES)[number];

export const REPO_SETUP_ADAPT_STAGE = {
    key: "adapt",
    command: "/adapt-pipeline",
    model: "opus",
    effort: "high",
} as const;

export const PRESET_FILE_MODES = [
    "create",
    "section",
    "adapt",
    "lock",
] as const;
export const SETUP_STAGE_KEYS = [
    "analyze",
    "develop",
    "review",
    "test",
    "pr",
] as const;
export type SetupStageKey = (typeof SETUP_STAGE_KEYS)[number];

const MAX_INSTALL_LENGTH = 500;
export const MAX_SETUP_REWORK_LOOPS = 5;
const OWNER_REPO = /^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/;
const SAFE_ROOTS = [".claude/", ".kanban/", "docs/", "specs/"];
const SKILL_NAME = /^[a-z0-9-]+$/;

/** Relative, without `..`, and inside the folders a preset is allowed to write to. */
export function isSafeRepoPath(path: string): boolean {
    if (path.includes("\\") || path.startsWith("/")) {
        return false;
    }
    if (path.split("/").some((segment) => segment === ".." || segment === "")) {
        return false;
    }
    return (
        path === "CLAUDE.md" || SAFE_ROOTS.some((root) => path.startsWith(root))
    );
}

const safePath = z.string().min(1).refine(isSafeRepoPath);
const skillName = z.string().regex(SKILL_NAME);

const whenSchema = z
    .object({
        stage: z.string().optional(),
        backlog: z.enum(["specs", "manual"]).optional(),
        specAuthoring: z.boolean().optional(),
    })
    .strict();

export const presetManifestSchema = z.object({
    version: z.literal(1),
    name: z.string(),
    pipeline: z.array(z.string()),
    files: z.array(
        z.object({
            from: z
                .string()
                .min(1)
                .refine((path) => !path.includes("..")),
            to: safePath,
            mode: z.enum(PRESET_FILE_MODES),
            when: whenSchema.optional(),
            title: z.string().optional(),
        })
    ),
    skills: z.object({
        own: z.array(
            z.object({
                name: skillName,
                mode: z.enum(["create", "adapt"]),
                when: whenSchema.optional(),
            })
        ),
        lock: z.string().min(1),
    }),
});

export const skillsLockSchema = z.object({
    version: z.literal(1),
    skills: z.record(
        skillName,
        z.object({
            group: z.string(),
            repo: z.string().regex(OWNER_REPO),
            commit: z.string().regex(/^[0-9a-f]{40}$/),
            path: z.string().refine((path) => !path.includes("..")),
            license: z.string().optional(),
            include: z.array(z.string()).optional(),
            extra: z.record(z.string(), z.string()).optional(),
            requires: z.array(z.string()).optional(),
        })
    ),
});

export type PresetManifest = z.infer<typeof presetManifestSchema>;
export type SkillsLock = z.infer<typeof skillsLockSchema>;

export const repoSetupOptionsSchema = z.object({
    name: z.string().trim().min(1),
    baseBranch: z.string().trim().min(1),
    branchPattern: z.string().includes(SLUG_PLACEHOLDER),
    backlogSource: z.enum(["specs", "manual"]),
    specAuthoring: z.boolean(),
    adapt: z.boolean(),
    install: z.string().trim().max(MAX_INSTALL_LENGTH).nullable(),
    stages: z.array(
        z.object({
            key: z.enum(SETUP_STAGE_KEYS),
            enabled: z.boolean(),
            model: modelAliasSchema,
            effort: effortSchema,
        })
    ),
    planApproval: stageApprovalSchema,
    maxReworkLoops: z.number().int().min(0).max(MAX_SETUP_REWORK_LOOPS),
});

export type RepoSetupOptions = z.infer<typeof repoSetupOptionsSchema>;

export type RepoDetectionFacts = {
    /** Manifest destinations that already exist in the repository. */
    existing: string[];
    /** "Modo board" state of each existing command the preset adapts. */
    commandSections: Record<string, BoardModeSection>;
    /** Existing section files that already carry the preset title. */
    titled: string[];
    /** Names of the folders under `.claude/skills/` that hold a `SKILL.md`. */
    skills: string[];
};

export type SetupFileStatus =
    | "new"
    | "section"
    | "adapted"
    | "existing"
    | "replaced"
    | "divergent";

export type SetupPlanItem =
    | {
          kind: "file";
          path: string;
          status: SetupFileStatus;
          choosable: boolean;
      }
    | {
          kind: "skill";
          name: string;
          source: "own" | "lock";
          group: string;
          status: "new" | "existing";
      };

type When = z.infer<typeof whenSchema> | undefined;

function isEnabled(when: When, options: RepoSetupOptions): boolean {
    if (!when) {
        return true;
    }
    if (when.stage !== undefined) {
        const stage = options.stages.find((item) => item.key === when.stage);
        if (!stage?.enabled) {
            return false;
        }
    }
    if (when.backlog !== undefined && when.backlog !== options.backlogSource) {
        return false;
    }
    return when.specAuthoring === undefined || options.specAuthoring;
}

const isCommand = (path: string) => path.startsWith(".claude/commands/");

type ManifestFile = PresetManifest["files"][number];

const COMMAND_SECTION_STATUS: Record<BoardModeSection, SetupFileStatus> = {
    marked: "existing",
    unmarked: "divergent",
    unterminated: "section",
    absent: "section",
};

function planExistingFile(
    file: ManifestFile,
    input: Pick<PlanInput, "detection" | "choices">
): SetupPlanItem {
    const { detection, choices } = input;
    const path = file.to;
    if (file.mode === "section") {
        const hasTitle =
            file.title !== undefined && detection.titled.includes(path);
        return {
            kind: "file",
            path,
            status: hasTitle ? "existing" : "section",
            choosable: false,
        };
    }
    if (file.mode === "adapt" && isCommand(path)) {
        const state = detection.commandSections[path] ?? "absent";
        return {
            kind: "file",
            path,
            status: COMMAND_SECTION_STATUS[state],
            choosable: false,
        };
    }
    return {
        kind: "file",
        path,
        status: choices[path] === "preset" ? "replaced" : "existing",
        choosable: true,
    };
}

function planFile(
    file: ManifestFile,
    input: Pick<PlanInput, "detection" | "options" | "choices">
): SetupPlanItem {
    if (input.detection.existing.includes(file.to)) {
        return planExistingFile(file, input);
    }
    return {
        kind: "file",
        path: file.to,
        status:
            file.mode === "adapt" && input.options.adapt ? "adapted" : "new",
        choosable: false,
    };
}

type PlanInput = {
    manifest: PresetManifest;
    lock: SkillsLock;
    detection: RepoDetectionFacts;
    options: RepoSetupOptions;
    choices: Record<string, "keep" | "preset">;
};

/** What the preparation pull request will do to each file and skill, in manifest order. */
export function planSetupFiles(input: PlanInput): SetupPlanItem[] {
    const { manifest, lock, detection, options } = input;
    const files = manifest.files
        .filter((file) => file.mode !== "lock" && isEnabled(file.when, options))
        .map((file) => planFile(file, input));

    const own = manifest.skills.own
        .filter((skill) => isEnabled(skill.when, options))
        .map(
            (skill): SetupPlanItem => ({
                kind: "skill",
                name: skill.name,
                source: "own",
                group: "own",
                status: detection.skills.includes(skill.name)
                    ? "existing"
                    : "new",
            })
        );
    const own_names = new Set(
        own.map((item) => (item.kind === "skill" ? item.name : ""))
    );
    const locked = Object.entries(lock.skills)
        .filter(([name]) => !own_names.has(name))
        .map(
            ([name, entry]): SetupPlanItem => ({
                kind: "skill",
                name,
                source: "lock",
                group: entry.group,
                status: detection.skills.includes(name) ? "existing" : "new",
            })
        );
    return [...files, ...own, ...locked];
}

type Draft = Record<string, unknown>;
const isDraft = (value: unknown): value is Draft =>
    value !== null && typeof value === "object" && !Array.isArray(value);

/**
 * Applies the form to the preset's `board.yml` model and returns the raw object, ready for
 * `parseBoardConfig` and for `renderSetupBoardYaml`. Turning a stage off also drops the
 * `onRework` that pointed at it.
 */
export function applySetupOptions(
    template: unknown,
    options: RepoSetupOptions
): Draft {
    const draft: Draft = isDraft(template) ? structuredClone(template) : {};
    draft.name = options.name;
    draft.baseBranch = options.baseBranch;
    draft.branchPattern = options.branchPattern;
    const protectedBranches = Array.isArray(draft.protectedBranches)
        ? (draft.protectedBranches as string[])
        : [];
    draft.protectedBranches = protectedBranches.includes(options.baseBranch)
        ? protectedBranches
        : [...protectedBranches, options.baseBranch];
    draft.backlog = {
        ...(isDraft(draft.backlog) ? draft.backlog : {}),
        source: options.backlogSource,
    };

    const enabled = new Set(
        options.stages
            .filter((stage) => stage.enabled)
            .map((stage) => stage.key)
    );
    const stages = (Array.isArray(draft.stages) ? draft.stages : [])
        .filter(isDraft)
        .filter((stage) => enabled.has(stage.key as SetupStageKey))
        .map((stage) => applyStageOptions(stage, options, enabled));
    draft.stages = stages;

    if (!(options.backlogSource === "specs" && options.specAuthoring)) {
        draft.specAuthoring = undefined;
    }
    draft.limits = {
        ...(isDraft(draft.limits) ? draft.limits : {}),
        maxReworkLoops: options.maxReworkLoops,
    };
    draft.environment = withoutUndefined({
        ...(isDraft(draft.environment) ? draft.environment : {}),
        install: options.install || undefined,
    });

    return withoutUndefined(draft);
}

function applyStageOptions(
    stage: Draft,
    options: RepoSetupOptions,
    enabled: Set<SetupStageKey>
): Draft {
    const chosen = options.stages.find((item) => item.key === stage.key);
    const next: Draft = {
        ...stage,
        model: chosen?.model ?? stage.model,
        effort: chosen?.effort ?? stage.effort,
    };
    if (stage.key === "analyze") {
        next.approval = options.planApproval;
    }
    if (
        typeof next.onRework === "string" &&
        !enabled.has(next.onRework as SetupStageKey)
    ) {
        next.onRework = undefined;
    }
    return withoutUndefined(next);
}

const withoutUndefined = (record: Draft): Draft =>
    Object.fromEntries(
        Object.entries(record).filter(([, value]) => value !== undefined)
    );
