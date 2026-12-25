import { describe, expect, it } from "vitest";
import type {
    GithubClient,
    GithubRepository,
    GithubTree,
} from "@/(shared)/lib/github/github-client";
import { FIXTURE_MANIFEST } from "@/(shared)/lib/repo-setup/fixtures/preset-fixture";
import { detectRepository } from "@/(shared)/lib/repo-setup/repo-detection";

const REPOSITORY: GithubRepository = {
    installationId: 1,
    owner: "acme",
    name: "loja",
    fullName: "acme/loja",
    defaultBranch: "main",
    private: false,
};

function clientFor(
    files: Record<string, string>,
    options: { truncated?: boolean } = {}
): GithubClient {
    const tree: GithubTree = {
        entries: options.truncated
            ? []
            : Object.keys(files).map((path) => ({
                  path,
                  type: "blob",
                  mode: "100644",
                  sha: "x",
              })),
        truncated: options.truncated ?? false,
    };
    return {
        getTree: () => Promise.resolve(tree),
        readFileUpTo: (_repo: unknown, path: string) => {
            const content = files[path];
            return Promise.resolve(
                content === undefined
                    ? null
                    : { sha: "x", size: content.length, content }
            );
        },
    } as unknown as GithubClient;
}

describe("detectRepository", () => {
    it("suggests the install command from the lockfile", async () => {
        const cases: [string, string | null][] = [
            ["pnpm-lock.yaml", "pnpm install --frozen-lockfile"],
            ["package-lock.json", "npm ci"],
            ["yarn.lock", "yarn install --frozen-lockfile"],
            ["bun.lockb", "bun install"],
            ["README.md", null],
        ];

        for (const [lockfile, expected] of cases) {
            const result = await detectRepository(
                clientFor({ [lockfile]: "" }),
                REPOSITORY,
                FIXTURE_MANIFEST
            );
            expect(result.suggestedInstall).toBe(expected);
        }
    });

    it("reads existing destinations, the Modo board state and the title", async () => {
        const result = await detectRepository(
            clientFor({
                ".claude/commands/analyze.md":
                    "# a\n<!-- board-mode:start -->\nx\n<!-- board-mode:end -->\n",
                "CLAUDE.md": "# P\n## Pipeline de agentes\n",
                ".claude/skills/caveman/SKILL.md": "---",
                ".claude/skills/caveman/extra.md": "x",
            }),
            REPOSITORY,
            FIXTURE_MANIFEST
        );

        expect(result.facts.existing).toEqual([
            ".claude/commands/analyze.md",
            "CLAUDE.md",
        ]);
        expect(result.facts.commandSections).toEqual({
            ".claude/commands/analyze.md": "marked",
        });
        expect(result.facts.titled).toEqual(["CLAUDE.md"]);
        expect(result.facts.skills).toEqual(["caveman"]);
        expect(result.hasBoardConfig).toBe(false);
    });

    it("knows when the repository already has a board.yml", async () => {
        const result = await detectRepository(
            clientFor({ ".kanban/board.yml": "version: 1" }),
            REPOSITORY,
            FIXTURE_MANIFEST
        );

        expect(result.hasBoardConfig).toBe(true);
        expect(result.facts.existing).toEqual([".kanban/board.yml"]);
    });

    it("recognises the agent-board stack only when every piece is there", async () => {
        const stack = {
            "turbo.json": "",
            "pnpm-lock.yaml": "",
            "apps/api/package.json": "",
            "apps/app/package.json": "",
        };

        const full = await detectRepository(
            clientFor(stack),
            REPOSITORY,
            FIXTURE_MANIFEST
        );
        const partial = await detectRepository(
            clientFor({
                "turbo.json": "",
                "pnpm-lock.yaml": "",
                "apps/api/package.json": "",
            }),
            REPOSITORY,
            FIXTURE_MANIFEST
        );

        expect(full.stackMatchesAgentBoard).toBe(true);
        expect(partial.stackMatchesAgentBoard).toBe(false);
    });

    it("falls back to probing the destinations when the tree is truncated", async () => {
        const result = await detectRepository(
            clientFor({ "CLAUDE.md": "# P" }, { truncated: true }),
            REPOSITORY,
            FIXTURE_MANIFEST
        );

        expect(result.facts.existing).toEqual(["CLAUDE.md"]);
        expect(result.facts.skills).toEqual([]);
    });
});
