import { maskSecrets } from "./secret-mask.ts";
import { isCardRepository, type ScanDeps } from "./secret-scan.ts";

export const COMPLETE_STAGE_TOOL = "mcp__kanban__complete_stage";
// Copies of the limits in `@repo/kanban-contract` (see `config.ts`); `runnerConstants.test.ts` fails on drift.
export const MAX_UNPUSHED_FILES = 20;
export const MAX_UNPUSHED_FILE_LENGTH = 200;

const GIT_TIMEOUT_MS = 5000;
const STATUS_TIMEOUT_MS = 10_000;
const STATUS_PREFIX_LENGTH = 3;
const INVISIBLE_OR_BACKTICK = /[\p{Cc}\p{Cf}`]/gu;

export type UnpushedWorkScope = {
    worktreeDir: string;
    gitCommonDir: string;
    branch: string;
    baseBranch: string;
    inCycle: boolean;
    /** Where the hook counts its refusals. */
    stateFile: string;
};

export type UnpushedWork =
    | { state: "pending"; commits: number; fileCount: number; files: string[] }
    | { state: "unchecked" };

/** A name the agent chose, made safe to show: it must not break out of a code span or carry a secret. */
export function cleanName(name: string): string {
    return maskSecrets(name.replace(INVISIBLE_OR_BACKTICK, "")).slice(
        0,
        MAX_UNPUSHED_FILE_LENGTH
    );
}

const UNCHECKED: UnpushedWork = { state: "unchecked" };

/**
 * What of the card's work is not on the remote branch, from local references only: a push
 * updates them. `null` when all of it is there.
 */
export async function findUnpushedWork(
    scope: Pick<
        UnpushedWorkScope,
        "worktreeDir" | "gitCommonDir" | "branch" | "baseBranch"
    >,
    run: ScanDeps["run"]
): Promise<UnpushedWork | null> {
    const dir = scope.worktreeDir;
    // The hook runs outside the sandbox, so git only runs in the card's own clone.
    if (!(await isCardRepository(dir, scope.gitCommonDir, run))) {
        return UNCHECKED;
    }
    const git = (args: string[], timeoutMs = GIT_TIMEOUT_MS) =>
        run(
            "git",
            [
                "--no-optional-locks",
                "-c",
                "core.fsmonitor=false",
                "-C",
                dir,
                ...args,
            ],
            { cwd: dir, timeoutMs }
        );

    const local = `refs/heads/${scope.branch}`;
    const remotes = [
        `refs/remotes/origin/${scope.branch}`,
        `refs/remotes/origin/${scope.baseBranch}`,
    ];
    const found = new Set<string>();
    for (const ref of [local, ...remotes]) {
        const { code } = await git(["rev-parse", "--verify", "--quiet", ref]);
        if (code === 0) {
            found.add(ref);
        } else if (code !== 1) {
            return UNCHECKED;
        }
    }
    const onRemote = remotes.filter((ref) => found.has(ref));
    if (onRemote.length === 0) {
        return UNCHECKED;
    }

    const ahead = await git([
        "rev-list",
        "--count",
        "HEAD",
        ...(found.has(local) ? [local] : []),
        "--not",
        ...onRemote,
    ]);
    // A submodule's own config is writable by the agent, so status never runs git inside one.
    const status = await git(
        [
            "status",
            "--porcelain=v1",
            "-z",
            "--untracked-files=normal",
            "--no-renames",
            "--ignore-submodules=dirty",
        ],
        STATUS_TIMEOUT_MS
    );
    if (ahead.code !== 0 || status.code !== 0) {
        return UNCHECKED;
    }

    const commits = Number(ahead.stdout.trim());
    const records = status.stdout.split("\0").filter((record) => record !== "");
    if (commits === 0 && records.length === 0) {
        return null;
    }
    return {
        state: "pending",
        commits,
        fileCount: records.length,
        files: records
            .slice(0, MAX_UNPUSHED_FILES)
            .map((record) => cleanName(record.slice(STATUS_PREFIX_LENGTH)))
            .filter((file) => file !== ""),
    };
}
