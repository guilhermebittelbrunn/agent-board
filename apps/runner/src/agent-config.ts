import { lstat, rm } from "node:fs/promises";
import path from "node:path";
import { runGit } from "./git.ts";
import { type Permissions, parsePermissions } from "./session.ts";
import { excludeFromGit } from "./stage-command.ts";

/** Copy of `AGENT_CONFIG_PATHS` in `@repo/kanban-contract`, which the CLI cannot import at run time. */
export const AGENT_CONFIG_PATHS: readonly string[] = [
    ".claude/settings.json",
    ".claude/settings.local.json",
    ".claude/hooks/",
    ".mcp.json",
];

const SETTINGS_FILE = ".claude/settings.json";
const FOLDERS = [".claude", ".claude/hooks"];

/** macOS opens `.Claude` and `.claude/ſettings.json` as the plain names, so both sides are folded first. */
const fold = (file: string) => file.normalize("NFKC").toLowerCase();

export function isAgentConfigPath(file: string): boolean {
    const folded = fold(file);
    return AGENT_CONFIG_PATHS.some(
        (entry) =>
            entry === folded ||
            entry.startsWith(`${folded}/`) ||
            (entry.endsWith("/") && folded.startsWith(entry))
    );
}

export class AgentConfigError extends Error {}

async function must(worktreeDir: string, args: string[]): Promise<string> {
    const result = await runGit({ args, cwd: worktreeDir });
    if (result.code !== 0) {
        const command = args.find((arg) => !arg.startsWith("-"));
        throw new AgentConfigError(
            `git ${command}: ${result.stderr.trim().split("\n").at(-1) ?? ""}`
        );
    }
    return result.stdout;
}

/** The agent config files among the NUL separated names a git command printed. */
async function listConfig(
    worktreeDir: string,
    args: string[]
): Promise<string[]> {
    const output = await must(worktreeDir, args);
    return output.split("\0").filter((file) => file && isAgentConfigPath(file));
}

/** One base commit for the whole run: another slot can fetch the same clone in between. */
export type BaseRefs = { tip: string; mergeBase: string };

export async function resolveBase(
    worktreeDir: string,
    baseBranch: string
): Promise<BaseRefs> {
    const run = async (args: string[]) => {
        const result = await runGit({ args, cwd: worktreeDir });
        if (result.code !== 0) {
            throw new AgentConfigError(
                `Não deu para comparar a branch com origin/${baseBranch}, de onde vêm as permissões do agente.`
            );
        }
        return result.stdout.trim();
    };
    const tip = await run([
        "rev-parse",
        "--verify",
        "--quiet",
        `refs/remotes/origin/${baseBranch}^{commit}`,
    ]);
    return { tip, mergeBase: await run(["merge-base", tip, "HEAD"]) };
}

export async function permissionsAt(
    worktreeDir: string,
    revision: string
): Promise<Permissions> {
    const entry = await must(worktreeDir, [
        "ls-tree",
        "-z",
        revision,
        "--",
        SETTINGS_FILE,
    ]);
    if (entry === "") {
        return { allow: [], deny: [] };
    }
    return parsePermissions(
        await must(worktreeDir, ["show", `${revision}:${SETTINGS_FILE}`])
    );
}

/** Deleting through a linked folder would delete outside the worktree. */
async function assertNoLinkedParent(worktreeDir: string, file: string) {
    let current = worktreeDir;
    for (const segment of file.split("/").slice(0, -1)) {
        current = path.join(current, segment);
        const stats = await lstat(current).catch(() => null);
        if (stats?.isSymbolicLink()) {
            throw new AgentConfigError(
                "A branch tem um link no caminho de um arquivo de configuração do agente; desfaça o link e rode a etapa de novo."
            );
        }
    }
}

/**
 * Puts the base's version of the agent config on disk, leaving the branch's commits as they are.
 * Returns the files it replaced, or `null` when the branch changed none. A branch that is only
 * behind the base is left alone: a file rewritten there would make merging the base fail.
 */
export async function restoreAgentConfig(
    worktreeDir: string,
    mergeBase: string
): Promise<string[] | null> {
    const tracked = await listConfig(worktreeDir, ["ls-files", "-z"]);
    if (tracked.length > 0) {
        // A restored file is hidden from `git diff`; a continuation has to look at the disk again.
        await must(worktreeDir, [
            "update-index",
            "--no-skip-worktree",
            "--",
            ...tracked,
        ]);
    }
    const changed = new Set([
        ...(await listConfig(worktreeDir, [
            "diff",
            "--name-only",
            "--no-renames",
            "-z",
            mergeBase,
        ])),
        ...(await listConfig(worktreeDir, [
            "ls-files",
            "--others",
            "-z",
            "--",
            ":(top,icase).claude",
            ":(top,icase,glob).mcp.*",
        ])),
    ]);
    if (changed.size === 0) {
        return null;
    }
    const replaced = [...changed].find((file) => FOLDERS.includes(fold(file)));
    if (replaced) {
        throw new AgentConfigError(
            `A branch trocou a pasta ${fold(replaced)} por um link, submódulo ou arquivo; desfaça a troca e rode a etapa de novo.`
        );
    }

    const inBase = await listConfig(worktreeDir, [
        "ls-tree",
        "-r",
        "--name-only",
        "-z",
        mergeBase,
    ]);
    // Removing comes before restoring: on a disk that ignores case, deleting `.Claude/x` deletes `.claude/x`.
    for (const file of changed) {
        if (!inBase.includes(file)) {
            await assertNoLinkedParent(worktreeDir, file);
            await rm(path.join(worktreeDir, file), {
                recursive: true,
                force: true,
            });
        }
    }
    if (inBase.length > 0) {
        await must(worktreeDir, [
            "--literal-pathspecs",
            "restore",
            `--source=${mergeBase}`,
            "--worktree",
            "--",
            ...inBase,
        ]);
    }
    const hidden = tracked.filter((file) => changed.has(file));
    if (hidden.length > 0) {
        await must(worktreeDir, [
            "update-index",
            "--skip-worktree",
            "--",
            ...hidden,
        ]);
    }
    for (const file of inBase.filter((entry) => !tracked.includes(entry))) {
        await excludeFromGit(worktreeDir, `/${file}`);
    }
    return [...changed];
}
