import { lstat, rm } from "node:fs/promises";
import path from "node:path";
import { runGit } from "./git.ts";
import { type Permissions, parsePermissions } from "./session.ts";
import { dropFromExclude, excludeFromGit } from "./stage-command.ts";

/** Copy of `AGENT_CONFIG_PATHS` in `@repo/kanban-contract`, which the CLI cannot import at run time. */
export const AGENT_CONFIG_PATHS: readonly string[] = [
    ".claude/settings.json",
    ".claude/settings.local.json",
    ".claude/hooks/",
    ".mcp.json",
];

const SETTINGS_FILE = ".claude/settings.json";
const FOLDERS = [".claude", ".claude/hooks"];
/** Keeps git from walking the whole worktree; `isAgentConfigPath` has the last word. */
const CONFIG_PATHSPECS = [":(top,icase).claude", ":(top,icase,glob).mcp.*"];
const ATTRIBUTES_FILE = /(^|\/)\.gitattributes$/;
const TRAILING_SLASH = /\/$/;

/**
 * macOS opens `.Claude` and `.claude/ſettings.json` as the plain names, so both sides are folded
 * first. Git prints a folder that is a repository of its own as `.claude/`, without its files.
 */
const fold = (file: string) =>
    file.normalize("NFKC").toLowerCase().replace(TRAILING_SLASH, "");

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

/** The NUL separated entries a git command printed. */
async function list(worktreeDir: string, args: string[]): Promise<string[]> {
    const output = await must(worktreeDir, args);
    return output.split("\0").filter((entry) => entry !== "");
}

const listConfig = async (worktreeDir: string, args: string[]) =>
    (await list(worktreeDir, args)).filter(isAgentConfigPath);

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
 * `info/exclude` belongs to the clone, so every card shares it. Once the base itself no longer has
 * a file some card deleted, a leftover entry would keep a card that brings it back from committing it.
 */
export async function forgetStaleExcludes(
    worktreeDir: string,
    tip: string
): Promise<void> {
    const inBase = await listConfig(worktreeDir, [
        "ls-tree",
        "-r",
        "--name-only",
        "-z",
        tip,
    ]);
    await dropFromExclude(
        worktreeDir,
        (pattern) =>
            pattern.startsWith("/") &&
            isAgentConfigPath(pattern.slice(1)) &&
            !inBase.includes(pattern.slice(1))
    );
}

/**
 * Moves to the index the agent config a session left without a commit when it stopped at the turn
 * limit. The restore rewrites the disk, and the next commit of the stage still carries this work.
 * Files a previous restore hid are skipped by git here, so the base's version is never staged.
 */
export async function stageUncommittedConfig(
    worktreeDir: string
): Promise<void> {
    const unmerged = await list(worktreeDir, [
        "diff",
        "--name-only",
        "--diff-filter=U",
        "-z",
    ]);
    if (unmerged.some(isAgentConfigPath)) {
        throw new AgentConfigError(
            "A sessão anterior parou num conflito de merge em arquivo de configuração do agente; rode a etapa de novo."
        );
    }
    const pending = new Set(
        await listConfig(worktreeDir, [
            "ls-files",
            "--modified",
            "--deleted",
            "--others",
            "--exclude-standard",
            "-z",
            "--",
            ...CONFIG_PATHSPECS,
        ])
    );
    if (pending.size > 0) {
        await must(worktreeDir, [
            "--literal-pathspecs",
            "add",
            "--all",
            "--",
            ...pending,
        ]);
    }
}

/**
 * A change in `.gitattributes` makes the checkout write other bytes (`eol=crlf`,
 * `working-tree-encoding`) for a file whose blob did not change: the CLI cannot read the settings
 * or run the hook, and `git diff` shows nothing.
 */
async function reencodedConfig(
    worktreeDir: string,
    mergeBase: string,
    changed: ReadonlySet<string>
): Promise<string[]> {
    const blobs = (
        await list(worktreeDir, ["ls-tree", "-r", "-z", mergeBase])
    ).flatMap((entry) => {
        const [meta = "", file = ""] = entry.split("\t");
        const [mode = "", , oid = ""] = meta.split(" ");
        return mode.startsWith("100") &&
            isAgentConfigPath(file) &&
            !changed.has(file)
            ? [{ file, oid }]
            : [];
    });
    if (blobs.length === 0) {
        return [];
    }
    const onDisk = await must(worktreeDir, [
        "hash-object",
        "--no-filters",
        "--",
        ...blobs.map(({ file }) => file),
    ]);
    const hashes = onDisk.trim().split("\n");
    return blobs
        .filter(({ oid }, index) => oid !== hashes[index])
        .map(({ file }) => file);
}

/** What differs from the base on disk or in the index, plus what only the attributes rewrote. */
async function configChanges(worktreeDir: string, mergeBase: string) {
    const diffArgs = ["diff", "--name-only", "--no-renames", "-z", mergeBase];
    // In a continuation the disk already has the base's version; only the index still shows the change.
    const diff = [
        ...(await list(worktreeDir, diffArgs)),
        ...(await list(worktreeDir, [...diffArgs, "--cached"])),
    ];
    const untracked = await list(worktreeDir, [
        "ls-files",
        "--others",
        "-z",
        "--",
        ...CONFIG_PATHSPECS,
        ":(top,icase).gitattributes",
    ]);
    const candidates = [...diff, ...untracked];
    const changed = new Set(candidates.filter(isAgentConfigPath));
    const attributesChanged = candidates.some((file) =>
        ATTRIBUTES_FILE.test(fold(file))
    );
    const reencoded = attributesChanged
        ? await reencodedConfig(worktreeDir, mergeBase, changed)
        : [];
    return {
        changed: new Set([...changed, ...reencoded]),
        reencoded,
        attributesChanged,
    };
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
        for (const flag of ["--no-skip-worktree", "--no-assume-unchanged"]) {
            await must(worktreeDir, ["update-index", flag, "--", ...tracked]);
        }
    }
    const { changed, reencoded, attributesChanged } = await configChanges(
        worktreeDir,
        mergeBase
    );
    if (changed.size === 0) {
        return null;
    }
    const replaced = [...changed].find((file) => FOLDERS.includes(fold(file)));
    if (replaced) {
        throw new AgentConfigError(
            `A branch trocou a pasta ${fold(replaced)} por um link, submódulo, repositório ou arquivo; desfaça a troca e rode a etapa de novo.`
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
        // Git skips a file whose blob is already checked out, so a reencoded one has to go first.
        if (!inBase.includes(file) || reencoded.includes(file)) {
            await assertNoLinkedParent(worktreeDir, file);
            await rm(path.join(worktreeDir, file), {
                recursive: true,
                force: true,
            });
        }
    }
    if (inBase.length > 0) {
        await must(worktreeDir, [
            ...(attributesChanged ? [`--attr-source=${mergeBase}`] : []),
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
