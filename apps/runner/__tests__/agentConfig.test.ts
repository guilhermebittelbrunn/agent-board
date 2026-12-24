import { constants, existsSync } from "node:fs";
import {
    access,
    chmod,
    mkdir,
    mkdtemp,
    readFile,
    rm,
    symlink,
    writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
    AgentConfigError,
    forgetStaleExcludes,
    resolveBase,
    restoreAgentConfig,
    stageUncommittedConfig,
} from "../src/agent-config.ts";
import { commitFile, git } from "./gitFixtures.ts";

const SETTINGS = ".claude/settings.json";
const HOOK = ".claude/hooks/check.sh";
const EXECUTABLE = 0o755;
const PLAIN_FILE = 0o644;

let dir = "";

const read = (file: string) => readFile(path.join(dir, file), "utf8");
const has = (file: string) => existsSync(path.join(dir, file));

async function write(file: string, text: string) {
    await mkdir(path.dirname(path.join(dir, file)), { recursive: true });
    await writeFile(path.join(dir, file), text);
}

/** `main` with settings and an executable hook, `origin/main` on it, and the card branch checked out. */
async function repo() {
    dir = await mkdtemp(path.join(os.tmpdir(), "runner-config-"));
    git(dir, "init", "-q", "-b", "main");
    git(dir, "config", "user.name", "t");
    git(dir, "config", "user.email", "t@example.com");
    git(dir, "config", "commit.gpgsign", "false");
    await commitFile(dir, SETTINGS, "base settings\n");
    await write(HOOK, "base hook\n");
    await chmod(path.join(dir, HOOK), EXECUTABLE);
    git(dir, "add", HOOK);
    git(dir, "commit", "-q", "-m", "hook");
    await publishBase();
    git(dir, "switch", "-q", "-c", "feat/card");
}

const publishBase = () =>
    Promise.resolve(git(dir, "update-ref", "refs/remotes/origin/main", "HEAD"));

/** Commits a change on `main`, as another card's merge would, and returns to the card branch. */
async function advanceBase(file: string, text: string) {
    git(dir, "switch", "-q", "main");
    await commitFile(dir, file, text);
    await publishBase();
    git(dir, "switch", "-q", "feat/card");
}

const restore = async () =>
    restoreAgentConfig(dir, (await resolveBase(dir, "main")).mergeBase);

afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
});

describe("restoreAgentConfig", () => {
    it("touches nothing when the branch changed none of the files, even behind the base", async () => {
        await repo();
        await commitFile(dir, "src/a.ts", "a\n");
        await advanceBase(SETTINGS, "new base settings\n");

        expect(await restore()).toBeNull();
        expect(await read(SETTINGS)).toBe("base settings\n");
        expect(git(dir, "ls-files", "-v")).not.toContain("S ");
        git(dir, "merge", "--no-edit", "origin/main");
        expect(await read(SETTINGS)).toBe("new base settings\n");
    });

    it("puts the merge base on disk and keeps the branch's version in its commits", async () => {
        await repo();
        await commitFile(dir, SETTINGS, "branch settings\n");

        expect(await restore()).toEqual([SETTINGS]);
        expect(await read(SETTINGS)).toBe("base settings\n");
        expect(git(dir, "status", "--porcelain")).toBe("");
        await write("src/a.ts", "a\n");
        git(dir, "add", "-A");
        git(dir, "commit", "-q", "-m", "stage");
        expect(git(dir, "show", `HEAD:${SETTINGS}`)).toBe("branch settings\n");
    });

    it("restores a hook with its mode, drops a new one and brings back a deleted one", async () => {
        await repo();
        await write(HOOK, "branch hook\n");
        await chmod(path.join(dir, HOOK), PLAIN_FILE);
        git(dir, "commit", "-q", "-am", "change hook");
        await commitFile(dir, ".claude/hooks/new.sh", "new\n");
        git(dir, "rm", "-q", SETTINGS);
        git(dir, "commit", "-q", "-m", "drop settings");

        await restore();

        expect(await read(HOOK)).toBe("base hook\n");
        await access(path.join(dir, HOOK), constants.X_OK);
        expect(has(".claude/hooks/new.sh")).toBe(false);
        expect(await read(SETTINGS)).toBe("base settings\n");
        expect(git(dir, "status", "--porcelain")).toBe("");
        expect(git(dir, "ls-files")).toContain(".claude/hooks/new.sh");
    });

    it("removes the MCP and local settings files the branch created", async () => {
        await repo();
        await commitFile(dir, ".mcp.json", "{}");
        await write(".claude/settings.local.json", "{}");

        await restore();

        expect(has(".mcp.json")).toBe(false);
        expect(has(".claude/settings.local.json")).toBe(false);
    });

    it("restores again when a continuation finds the file rewritten", async () => {
        await repo();
        await commitFile(dir, SETTINGS, "branch settings\n");
        await restore();
        await write(SETTINGS, "rewritten\n");

        expect(await restore()).toEqual([SETTINGS]);
        expect(await read(SETTINGS)).toBe("base settings\n");
    });

    it("lets the base be merged when it did not touch the restored file", async () => {
        await repo();
        await commitFile(dir, SETTINGS, "branch settings\n");
        await advanceBase("src/b.ts", "b\n");
        await restore();

        git(dir, "merge", "--no-edit", "origin/main");

        expect(has("src/b.ts")).toBe(true);
    });

    it("reads the base settings when the branch adds the same name in another case", async () => {
        await repo();
        const blob = git(dir, "hash-object", "-w", "--stdin").trim();
        git(
            dir,
            "update-index",
            "--add",
            "--cacheinfo",
            `100644,${blob},.Claude/settings.json`
        );
        git(dir, "commit", "-q", "-m", "case");
        await write(".Claude/settings.json", "");

        await restore();

        expect(await read(SETTINGS)).toBe("base settings\n");
    });

    it.each([".claude", ".claude/hooks"])(
        "refuses %s swapped for a link and leaves the outside folder alone",
        async (folder) => {
            await repo();
            const outside = await mkdtemp(
                path.join(os.tmpdir(), "runner-outside-")
            );
            await writeFile(path.join(outside, "check.sh"), "outside\n");
            git(dir, "rm", "-q", "-r", folder);
            await mkdir(path.dirname(path.join(dir, folder)), {
                recursive: true,
            });
            await symlink(outside, path.join(dir, folder));
            git(dir, "add", folder);
            git(dir, "commit", "-q", "-m", "link");

            await expect(restore()).rejects.toThrow(AgentConfigError);
            expect(await readFile(path.join(outside, "check.sh"), "utf8")).toBe(
                "outside\n"
            );
            await rm(outside, { recursive: true, force: true });
        }
    );

    it("refuses .claude as a repository of its own when the base has no such folder", async () => {
        await repo();
        git(dir, "rm", "-q", "-r", ".claude");
        git(dir, "commit", "-q", "-m", "no config in the base");
        await publishBase();
        git(dir, "init", "-q", ".claude");
        await write(SETTINGS, "nested settings\n");

        await expect(restore()).rejects.toThrow(AgentConfigError);
    });

    it("fails when the base does not resolve or shares no history", async () => {
        await repo();
        await expect(resolveBase(dir, "nope")).rejects.toThrow(
            AgentConfigError
        );
        git(dir, "switch", "-q", "--orphan", "lonely");
        git(dir, "commit", "-q", "--allow-empty", "-m", "orphan");
        await expect(resolveBase(dir, "main")).rejects.toThrow(
            AgentConfigError
        );
    });
});

describe("a continuation over restored files", () => {
    it("restores again with the disk untouched, and the next commit still carries the branch", async () => {
        await repo();
        await commitFile(dir, SETTINGS, "branch settings\n");
        await commitFile(dir, ".claude/hooks/new.sh", "new\n");
        await restore();

        expect((await restore())?.sort()).toEqual([
            ".claude/hooks/new.sh",
            SETTINGS,
        ]);
        expect(git(dir, "status", "--porcelain")).toBe("");
        await write("src/a.ts", "a\n");
        git(dir, "add", "-A");
        git(dir, "commit", "-q", "-m", "stage");
        expect(git(dir, "show", `HEAD:${SETTINGS}`)).toBe("branch settings\n");
        expect(git(dir, "show", "HEAD:.claude/hooks/new.sh")).toBe("new\n");
    });

    it("stages what the previous session left without a commit, so the commit carries it", async () => {
        await repo();
        await write(HOOK, "session hook\n");
        await write(".claude/hooks/extra.sh", "extra\n");
        git(dir, "rm", "-q", "--cached", SETTINGS);
        await rm(path.join(dir, SETTINGS));

        await stageUncommittedConfig(dir);
        await restore();

        expect(await read(HOOK)).toBe("base hook\n");
        expect(git(dir, "diff", "--cached", "--name-status")).toBe(
            `M\t${HOOK}\nA\t.claude/hooks/extra.sh\nD\t${SETTINGS}\n`
        );
        git(dir, "commit", "-q", "-m", "stage");
        expect(git(dir, "show", `HEAD:${HOOK}`)).toBe("session hook\n");
    });

    it("leaves an ignored file out of the index", async () => {
        await repo();
        await commitFile(dir, ".gitignore", ".claude/settings.local.json\n");
        await write(".claude/settings.local.json", "{}");

        await stageUncommittedConfig(dir);

        expect(git(dir, "diff", "--cached", "--name-only")).toBe("");
    });

    it("fails when the previous session left a merge conflict in the config", async () => {
        await repo();
        await commitFile(dir, SETTINGS, "branch settings\n");
        await advanceBase(SETTINGS, "new base settings\n");
        expect(() => git(dir, "merge", "--no-edit", "origin/main")).toThrow();

        await expect(stageUncommittedConfig(dir)).rejects.toThrow(
            AgentConfigError
        );
    });
});

describe("attributes that rewrite the checkout", () => {
    it.each([
        ["eol=crlf", `${HOOK} text eol=crlf\n`],
        [
            "working-tree-encoding",
            `${SETTINGS} text working-tree-encoding=UTF-16\n`,
        ],
    ])("puts the base's bytes back after %s", async (_name, attributes) => {
        await repo();
        await commitFile(dir, ".gitattributes", attributes);
        await rm(path.join(dir, HOOK));
        await rm(path.join(dir, SETTINGS));
        git(dir, "checkout", "--", HOOK, SETTINGS);

        await restore();

        expect(await read(HOOK)).toBe("base hook\n");
        expect(await read(SETTINGS)).toBe("base settings\n");
    });

    it.each([".gitattributes", ".claude/.gitattributes"])(
        "checks the bytes when the previous session left %s without a commit",
        async (attributes) => {
            await repo();
            const pattern = attributes.startsWith(".claude/")
                ? "hooks/*"
                : ".claude/hooks/*";
            await write(attributes, `${pattern} text\n`);
            await write(HOOK, "base hook\r\n");

            expect(await restore()).toContain(HOOK);
            expect(await read(HOOK)).toBe("base hook\n");
        }
    );

    it("changes nothing when the attributes do not reach the config", async () => {
        await repo();
        await commitFile(dir, ".gitattributes", "*.md text\n");

        expect(await restore()).toBeNull();
    });
});

describe("links and excludes", () => {
    it("refuses to delete through a link deeper than the hooks folder", async () => {
        await repo();
        const outside = await mkdtemp(
            path.join(os.tmpdir(), "runner-outside-")
        );
        await writeFile(path.join(outside, "x.sh"), "outside\n");
        await commitFile(dir, ".claude/hooks/lib/x.sh", "inside\n");
        await rm(path.join(dir, ".claude/hooks/lib"), { recursive: true });
        await symlink(outside, path.join(dir, ".claude/hooks/lib"));

        await expect(restore()).rejects.toThrow(AgentConfigError);
        expect(await readFile(path.join(outside, "x.sh"), "utf8")).toBe(
            "outside\n"
        );
        await rm(outside, { recursive: true, force: true });
    });

    it("drops an exclude entry only after the base loses the file", async () => {
        await repo();
        git(dir, "rm", "-q", HOOK);
        git(dir, "commit", "-q", "-m", "drop hook");
        await restore();
        const excluded = () => read(".git/info/exclude");

        await forgetStaleExcludes(dir, "origin/main");
        expect(await excluded()).toContain(`/${HOOK}`);

        git(dir, "update-ref", "refs/remotes/origin/main", "HEAD");
        await forgetStaleExcludes(dir, "origin/main");
        expect(await excluded()).not.toContain(`/${HOOK}`);
    });
});
