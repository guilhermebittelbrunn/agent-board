import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { provideStageCommand } from "../src/stage-command.ts";

const COMMAND_FILE = ".claude/commands/resolve-conflicts.md";
const COMMAND_TEXT = "# Resolve conflicts\n";

let root = "";

function git(cwd: string, ...args: string[]): string {
    return execFileSync("git", args, {
        cwd,
        encoding: "utf8",
        env: {
            ...process.env,
            GIT_AUTHOR_NAME: "t",
            GIT_AUTHOR_EMAIL: "t@example.com",
            GIT_COMMITTER_NAME: "t",
            GIT_COMMITTER_EMAIL: "t@example.com",
        },
    });
}

async function commitFile(cwd: string, file: string, text: string) {
    await mkdir(path.dirname(path.join(cwd, file)), { recursive: true });
    await writeFile(path.join(cwd, file), text);
    git(cwd, "add", file);
    git(cwd, "commit", "-q", "-m", `add ${file}`);
}

/** A clone whose card branch was cut before the base gained the command. */
async function cloneWithOldCardBranch() {
    root = await mkdtemp(path.join(os.tmpdir(), "runner-command-"));
    const origin = path.join(root, "origin");
    await mkdir(origin);
    git(origin, "init", "-q", "-b", "main");
    await commitFile(origin, "README.md", "repo\n");
    git(origin, "branch", "feat/card");
    await commitFile(origin, COMMAND_FILE, COMMAND_TEXT);
    const clone = path.join(root, "clone");
    git(root, "clone", "-q", origin, clone);
    const worktree = path.join(root, "worktree");
    git(
        clone,
        "worktree",
        "add",
        "-q",
        "-B",
        "feat/card",
        worktree,
        "origin/feat/card"
    );
    return worktree;
}

afterEach(async () => {
    await rm(root, { recursive: true, force: true });
});

describe("provideStageCommand", () => {
    it("writes the base's command into a branch that lacks it, ignored by git", async () => {
        const worktree = await cloneWithOldCardBranch();

        const source = await provideStageCommand({
            worktreeDir: worktree,
            command: "/resolve-conflicts",
            baseBranch: "main",
        });

        expect(source).toBe("base");
        expect(await readFile(path.join(worktree, COMMAND_FILE), "utf8")).toBe(
            COMMAND_TEXT
        );
        expect(git(worktree, "status", "--porcelain")).toBe("");
    });

    it("lets the base merge over the ignored copy", async () => {
        const worktree = await cloneWithOldCardBranch();
        await provideStageCommand({
            worktreeDir: worktree,
            command: "/resolve-conflicts",
            baseBranch: "main",
        });

        git(worktree, "merge", "--no-edit", "-q", "origin/main");

        expect(git(worktree, "ls-files", COMMAND_FILE).trim()).toBe(
            COMMAND_FILE
        );
    });

    it("keeps the branch's own command", async () => {
        const worktree = await cloneWithOldCardBranch();
        await commitFile(worktree, COMMAND_FILE, "# branch version\n");

        const source = await provideStageCommand({
            worktreeDir: worktree,
            command: "/resolve-conflicts",
            baseBranch: "main",
        });

        expect(source).toBe("branch");
        expect(await readFile(path.join(worktree, COMMAND_FILE), "utf8")).toBe(
            "# branch version\n"
        );
    });

    it("reports a command neither side has", async () => {
        const worktree = await cloneWithOldCardBranch();

        const source = await provideStageCommand({
            worktreeDir: worktree,
            command: "/unknown",
            baseBranch: "main",
        });

        expect(source).toBe("missing");
        expect(
            existsSync(path.join(worktree, ".claude/commands/unknown.md"))
        ).toBe(false);
    });
});
