import { parse, stringify } from "yaml";
import {
    type BoardConfig,
    effortSchema,
    modelAliasSchema,
    parseBoardConfig,
    stageApprovalSchema,
} from "./boardConfig";
import {
    type BoardConfigIssue,
    toBoardConfigIssues,
} from "./boardConfigIssues";
import {
    applySetupOptions,
    MAX_SETUP_REWORK_LOOPS,
    type PresetManifest,
    presetManifestSchema,
    type RepoSetupOptions,
    SETUP_STAGE_KEYS,
    type SetupStageKey,
    type SkillsLock,
    skillsLockSchema,
} from "./repoSetup";

/** Header line plus the YAML of the raw config, which stays valid for `parseBoardConfigYaml`. */
export function renderSetupBoardYaml(
    config: unknown,
    presetRef: string
): string {
    return `# Gerado pelo agent-board com o preset ${presetRef}.\n${stringify(config)}`;
}

export function parsePresetManifest(
    text: string
): { ok: true; manifest: PresetManifest } | { ok: false } {
    try {
        const parsed = presetManifestSchema.safeParse(parse(text));
        return parsed.success
            ? { ok: true, manifest: parsed.data }
            : { ok: false };
    } catch {
        return { ok: false };
    }
}

export function parseSkillsLock(
    text: string
): { ok: true; lock: SkillsLock } | { ok: false } {
    try {
        const parsed = skillsLockSchema.safeParse(JSON.parse(text));
        return parsed.success ? { ok: true, lock: parsed.data } : { ok: false };
    } catch {
        return { ok: false };
    }
}

export type SetupBoardYamlResult =
    | { ok: true; text: string; config: BoardConfig }
    | { ok: false; issues: BoardConfigIssue[] };

/** The same call runs in the form preview and on the server, so both agree on what is valid. */
export function buildSetupBoardYaml(
    templateText: string,
    options: RepoSetupOptions,
    presetRef: string
): SetupBoardYamlResult {
    let template: unknown;
    try {
        template = parse(templateText);
    } catch {
        return {
            ok: false,
            issues: [{ path: "", rule: "yaml_syntax", params: {} }],
        };
    }
    const draft = applySetupOptions(template, options);
    const parsed = parseBoardConfig(draft);
    if (!parsed.success) {
        return { ok: false, issues: toBoardConfigIssues(parsed.error, draft) };
    }
    return {
        ok: true,
        text: renderSetupBoardYaml(draft, presetRef),
        config: parsed.data,
    };
}

export type SetupTemplateStage = {
    key: SetupStageKey;
    column: string;
    command: string;
};

export type SetupFormDefaults = {
    options: RepoSetupOptions;
    /** The preset's own columns and commands, to label the stage switches. */
    stages: SetupTemplateStage[];
};

const DEFAULT_SETUP_REWORK_LOOPS = 2;

const isRecord = (value: unknown): value is Record<string, unknown> =>
    value !== null && typeof value === "object" && !Array.isArray(value);

const textOf = (value: unknown, fallback: string): string =>
    typeof value === "string" && value !== "" ? value : fallback;

/** The form's starting values, read from the preset's `board.yml` model; `null` when it has no stages. */
export function readSetupFormDefaults(
    templateText: string,
    base: {
        name: string;
        baseBranch: string;
        install: string | null;
        adapt: boolean;
    }
): SetupFormDefaults | null {
    let template: unknown;
    try {
        template = parse(templateText);
    } catch {
        return null;
    }
    if (!(isRecord(template) && Array.isArray(template.stages))) {
        return null;
    }
    const known = new Set<string>(SETUP_STAGE_KEYS);
    const raw = template.stages
        .filter(isRecord)
        .filter((stage) => known.has(String(stage.key)));
    const formStages = raw.map((stage) => ({
        key: stage.key as SetupStageKey,
        column: textOf(stage.column, String(stage.key)),
        command: textOf(stage.command, ""),
        model: modelAliasSchema.catch("sonnet").parse(stage.model),
        effort: effortSchema.catch("medium").parse(stage.effort),
    }));
    if (formStages.length === 0) {
        return null;
    }
    const analyze = raw.find((stage) => stage.key === "analyze");
    const limits = isRecord(template.limits) ? template.limits : {};
    const loops = Number(limits.maxReworkLoops);
    const approval = stageApprovalSchema.safeParse(analyze?.approval);
    return {
        options: {
            name: base.name,
            baseBranch: base.baseBranch,
            branchPattern: textOf(template.branchPattern, "feat/{slug}"),
            backlogSource: "specs",
            specAuthoring: true,
            adapt: base.adapt,
            install: base.install,
            stages: formStages.map(({ key, model, effort }) => ({
                key,
                enabled: true,
                model,
                effort,
            })),
            planApproval: approval.success ? approval.data : "optional",
            maxReworkLoops: Number.isInteger(loops)
                ? Math.min(Math.max(loops, 0), MAX_SETUP_REWORK_LOOPS)
                : DEFAULT_SETUP_REWORK_LOOPS,
        },
        stages: formStages.map(({ key, column, command }) => ({
            key,
            column,
            command,
        })),
    };
}
