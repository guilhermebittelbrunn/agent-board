import type { PresetManifest, SkillsLock } from "@repo/kanban-contract";
import {
    parsePresetManifest,
    parseSkillsLock,
} from "@repo/kanban-contract/board-config-yaml";
import { env } from "@/env";
import { resolveGithubClientMode } from "../github/github-app-config";
import {
    FIXTURE_BOARD_TEMPLATE,
    FIXTURE_LOCK,
    FIXTURE_MANIFEST,
} from "./fixtures/preset-fixture";

export const PRESET_REPOSITORY = "guilhermebittelbrunn/ai-tooling";
export const PRESET_DIRECTORY = "generic";
const BOARD_TEMPLATE_PATH = ".kanban/board.yml";
const REQUEST_TIMEOUT_MS = 10_000;

export type Preset = {
    ref: string;
    manifest: PresetManifest;
    lock: SkillsLock;
    boardTemplate: string;
};

export class PresetUnavailableError extends Error {
    constructor() {
        super("preset unavailable");
        this.name = "PresetUnavailableError";
    }
}

// A tag does not move, so a loaded preset is kept for the life of the instance.
const cache = new Map<string, Preset>();

export async function fetchPresetText(
    ref: string,
    path: string
): Promise<string> {
    const url = `https://raw.githubusercontent.com/${PRESET_REPOSITORY}/refs/tags/${ref}/${PRESET_DIRECTORY}/${path}`;
    let response: Response;
    try {
        response = await fetch(url, {
            headers: { "User-Agent": "agent-board" },
            signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
    } catch {
        throw new PresetUnavailableError();
    }
    if (!response.ok) {
        throw new PresetUnavailableError();
    }
    return await response.text();
}

async function readPreset(ref: string): Promise<Preset> {
    if (resolveGithubClientMode(env) === "fake") {
        return {
            ref,
            manifest: FIXTURE_MANIFEST,
            lock: FIXTURE_LOCK,
            boardTemplate: FIXTURE_BOARD_TEMPLATE,
        };
    }
    const manifest = parsePresetManifest(
        await fetchPresetText(ref, "manifest.yml")
    );
    if (!manifest.ok) {
        throw new PresetUnavailableError();
    }
    const [lockText, boardTemplate] = await Promise.all([
        fetchPresetText(ref, manifest.manifest.skills.lock),
        fetchPresetText(ref, BOARD_TEMPLATE_PATH),
    ]);
    const lock = parseSkillsLock(lockText);
    if (!lock.ok) {
        throw new PresetUnavailableError();
    }
    return { ref, manifest: manifest.manifest, lock: lock.lock, boardTemplate };
}

/** Throws `PresetUnavailableError` when the preset repository is down or its files do not parse. */
export async function loadPreset(ref: string): Promise<Preset> {
    const cached = cache.get(ref);
    if (cached) {
        return cached;
    }
    const preset = await readPreset(ref);
    cache.set(ref, preset);
    return preset;
}
