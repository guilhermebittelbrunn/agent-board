import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
    parsePresetManifest,
    parseSkillsLock,
} from "@repo/kanban-contract/board-config-yaml";
import type { RepoSetupDetectionDTO } from "@repo/sdk/src/types";

const presetFixture = (name: string) =>
    readFileSync(
        resolve(
            __dirname,
            "../../../../packages/kanban-contract/__tests__/fixtures/preset",
            name
        ),
        "utf8"
    );

const manifest = parsePresetManifest(presetFixture("manifest.yml"));
const lock = parseSkillsLock(presetFixture("preset-lock.json"));
if (!(manifest.ok && lock.ok)) {
    throw new Error("preset fixtures are invalid");
}
const presetManifest = manifest.manifest;
const presetLock = lock.lock;

export function detectionFixture(
    overrides: Partial<RepoSetupDetectionDTO> = {}
): RepoSetupDetectionDTO {
    return {
        repository: {
            installationId: 1,
            owner: "acme",
            name: "loja",
            fullName: "acme/loja",
            defaultBranch: "main",
            private: false,
        },
        status: "needs_setup",
        presetRef: "generic/v1.0.0",
        manifest: presetManifest,
        lock: presetLock,
        boardTemplate: presetFixture("board.yml"),
        facts: { existing: [], commandSections: {}, titled: [], skills: [] },
        suggestedInstall: "npm ci",
        stackMatchesAgentBoard: false,
        setupId: null,
        ...overrides,
    };
}
