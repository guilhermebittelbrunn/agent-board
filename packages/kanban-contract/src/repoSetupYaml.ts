import { parse, stringify } from "yaml";
import { type BoardConfig, parseBoardConfig } from "./boardConfig";
import {
    type BoardConfigIssue,
    toBoardConfigIssues,
} from "./boardConfigIssues";
import {
    applySetupOptions,
    type PresetManifest,
    presetManifestSchema,
    type RepoSetupOptions,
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
