import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/env", () => ({ env: {} }));
vi.mock("@/(shared)/lib/github/github-app-config", () => ({
    resolveGithubClientMode: () => "app",
}));

import {
    fetchLockedSkillFiles,
    SkillUnavailableError,
} from "@/(shared)/lib/repo-setup/setup-sources";

const COMMIT = "38b88903a5080c72a8c0472e79dcc9ffbf07938b";

const stubRepository = (paths: string[]) => {
    const fetchMock = vi.fn((url: string) =>
        Promise.resolve(
            url.startsWith("https://api.github.com/")
                ? Response.json({
                      tree: paths.map((path) => ({ path, type: "blob" })),
                  })
                : new Response(url)
        )
    );
    vi.stubGlobal("fetch", fetchMock);
};

const pathsOf = async (
    name: string,
    entry: Parameters<typeof fetchLockedSkillFiles>[1]
) => (await fetchLockedSkillFiles(name, entry)).map((file) => file.path).sort();

describe("fetchLockedSkillFiles", () => {
    beforeEach(() => {
        vi.unstubAllGlobals();
    });
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it("reads a skill that lives at the repository root", async () => {
        stubRepository(["SKILL.md", "README.md", "scripts/check.py"]);

        const files = await fetchLockedSkillFiles("root-skill", {
            group: "base",
            repo: "owner/root-skill",
            commit: COMMIT,
            path: ".",
        });

        expect(files.map((file) => file.path).sort()).toEqual([
            ".claude/skills/root-skill/README.md",
            ".claude/skills/root-skill/SKILL.md",
            ".claude/skills/root-skill/scripts/check.py",
        ]);
        expect(
            files
                .find((file) => file.path.endsWith("/SKILL.md"))
                ?.bytes.toString()
        ).toBe(
            `https://raw.githubusercontent.com/owner/root-skill/${COMMIT}/SKILL.md`
        );
    });

    it("applies include to a skill at the repository root", async () => {
        stubRepository(["SKILL.md", "README.md", "references/a.md"]);

        expect(
            await pathsOf("root-include", {
                group: "base",
                repo: "owner/root-include",
                commit: COMMIT,
                path: ".",
                include: ["SKILL.md", "references"],
            })
        ).toEqual([
            ".claude/skills/root-include/SKILL.md",
            ".claude/skills/root-include/references/a.md",
        ]);
    });

    it("keeps only the folder of a nested skill, plus the license", async () => {
        stubRepository([
            "LICENSE",
            "README.md",
            "skills/nested/SKILL.md",
            "skills/nested-other/SKILL.md",
        ]);

        expect(
            await pathsOf("nested", {
                group: "design",
                repo: "owner/nested",
                commit: COMMIT,
                path: "skills/nested",
                license: "LICENSE",
            })
        ).toEqual([
            ".claude/skills/nested/LICENSE",
            ".claude/skills/nested/SKILL.md",
        ]);
    });

    it("names the skill when its SKILL.md is missing", async () => {
        stubRepository(["README.md"]);

        await expect(
            fetchLockedSkillFiles("gone", {
                group: "base",
                repo: "owner/gone",
                commit: COMMIT,
                path: ".",
            })
        ).rejects.toEqual(new SkillUnavailableError("gone"));
    });
});
