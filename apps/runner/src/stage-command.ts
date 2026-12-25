import { existsSync } from "node:fs";
import { appendFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { runGit } from "./git.ts";

export type StageCommandSource = "branch" | "base" | "missing";

/**
 * A card branch cut before the repository gained a command (e.g. `/resolve-conflicts`) does
 * not have it, and `claude -p` then runs the command name as free text. The base's copy is
 * written into the worktree and listed in `info/exclude`: an ignored file never reaches a
 * commit, and git treats it as expendable, so merging the base over it does not conflict.
 */
export async function provideStageCommand(input: {
    worktreeDir: string;
    command: string;
    baseBranch: string;
}): Promise<StageCommandSource> {
    const relative = `.claude/commands/${input.command.slice(1)}.md`;
    const file = path.join(input.worktreeDir, relative);
    if (existsSync(file)) {
        return "branch";
    }
    const shown = await runGit({
        args: ["show", `origin/${input.baseBranch}:${relative}`],
        cwd: input.worktreeDir,
    });
    if (shown.code !== 0) {
        return "missing";
    }
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, shown.stdout);
    await excludeFromGit(input.worktreeDir, `/${relative}`);
    return "base";
}

async function excludeFileOf(worktreeDir: string): Promise<string | null> {
    const located = await runGit({
        args: ["rev-parse", "--git-path", "info/exclude"],
        cwd: worktreeDir,
    });
    return located.code === 0
        ? path.resolve(worktreeDir, located.stdout.trim())
        : null;
}

export async function excludeFromGit(worktreeDir: string, pattern: string) {
    const excludeFile = await excludeFileOf(worktreeDir);
    if (excludeFile === null) {
        return;
    }
    const current = await readFile(excludeFile, "utf8").catch(() => "");
    if (current.split("\n").includes(pattern)) {
        return;
    }
    await mkdir(path.dirname(excludeFile), { recursive: true });
    const separator = current === "" || current.endsWith("\n") ? "" : "\n";
    await appendFile(excludeFile, `${separator}${pattern}\n`);
}

export async function dropFromExclude(
    worktreeDir: string,
    stale: (pattern: string) => boolean
) {
    const excludeFile = await excludeFileOf(worktreeDir);
    if (excludeFile === null) {
        return;
    }
    const lines = (await readFile(excludeFile, "utf8").catch(() => "")).split(
        "\n"
    );
    const kept = lines.filter((line) => !stale(line));
    if (kept.length < lines.length) {
        await writeFile(excludeFile, kept.join("\n"));
    }
}
