import {
    type BoardModeSection,
    locateBoardModeSection,
    type PresetManifest,
    type RepoDetectionFacts,
} from "@repo/kanban-contract";
import type { GithubClient, GithubRepository } from "../github/github-client";
import { BOARD_CONFIG_PATH } from "../github/github-sample-repositories";

const MAX_READ_BYTES = 524_288;
const SKILL_FILE = /^\.claude\/skills\/([^/]+)\/SKILL\.md$/;

const LOCKFILE_COMMANDS: [string, string][] = [
    ["pnpm-lock.yaml", "pnpm install --frozen-lockfile"],
    ["package-lock.json", "npm ci"],
    ["yarn.lock", "yarn install --frozen-lockfile"],
    ["bun.lock", "bun install"],
    ["bun.lockb", "bun install"],
];

const AGENT_BOARD_STACK = [
    "turbo.json",
    "pnpm-lock.yaml",
    "apps/api",
    "apps/app",
];

export type RepoDetection = {
    facts: RepoDetectionFacts;
    hasBoardConfig: boolean;
    suggestedInstall: string | null;
    stackMatchesAgentBoard: boolean;
};

const isCommand = (path: string) => path.startsWith(".claude/commands/");

async function readDestinations(
    client: GithubClient,
    repository: GithubRepository,
    manifest: PresetManifest,
    existing: string[]
): Promise<Pick<RepoDetectionFacts, "commandSections" | "titled">> {
    const commandSections: Record<string, BoardModeSection> = {};
    const titled: string[] = [];
    for (const file of manifest.files) {
        if (!existing.includes(file.to)) {
            continue;
        }
        const needsSection = file.mode === "adapt" && isCommand(file.to);
        const needsTitle = file.mode === "section" && file.title !== undefined;
        if (!(needsSection || needsTitle)) {
            continue;
        }
        const readout = await client.readFileUpTo(
            repository,
            file.to,
            repository.defaultBranch,
            MAX_READ_BYTES
        );
        const content = readout?.content ?? "";
        if (needsSection) {
            commandSections[file.to] = locateBoardModeSection(content);
        } else if (file.title && content.includes(file.title)) {
            titled.push(file.to);
        }
    }
    return { commandSections, titled };
}

/**
 * Reads what the repository already has from one recursive tree. When GitHub truncates the
 * tree, only the manifest destinations are probed one by one and existing skills are not listed.
 */
export async function detectRepository(
    client: GithubClient,
    repository: GithubRepository,
    manifest: PresetManifest
): Promise<RepoDetection> {
    const tree = await client.getTree(repository, repository.defaultBranch);
    const paths = new Set(tree?.entries.map((entry) => entry.path) ?? []);

    if (tree?.truncated) {
        for (const file of manifest.files) {
            const found = await client.readFileUpTo(
                repository,
                file.to,
                repository.defaultBranch,
                0
            );
            if (found) {
                paths.add(file.to);
            }
        }
    }

    const existing = manifest.files
        .filter((file) => file.mode !== "lock" && paths.has(file.to))
        .map((file) => file.to);
    const skills = [...paths].flatMap(
        (path) => SKILL_FILE.exec(path)?.[1] ?? []
    );
    const read = await readDestinations(client, repository, manifest, existing);

    return {
        facts: { existing, skills, ...read },
        hasBoardConfig: paths.has(BOARD_CONFIG_PATH),
        suggestedInstall:
            LOCKFILE_COMMANDS.find(([lockfile]) => paths.has(lockfile))?.[1] ??
            null,
        stackMatchesAgentBoard: AGENT_BOARD_STACK.every((entry) =>
            [...paths].some(
                (path) => path === entry || path.startsWith(`${entry}/`)
            )
        ),
    };
}
