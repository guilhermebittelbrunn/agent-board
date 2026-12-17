import { parse, stringify } from "yaml";
import {
    type PresetManifest,
    presetManifestSchema,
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
