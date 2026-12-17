import { execFileSync } from "node:child_process";
import os from "node:os";
import path from "node:path";

export type ProtectedWriteKind = "commit" | "push" | "force_push";

export type ProtectedWrite = {
    kind: ProtectedWriteKind;
    /** `null` when the push names no readable destination, as with `--all` or `--mirror`. */
    branch: string | null;
};

export type ProtectedWriteContext = {
    cwd: string;
    protectedBranches: readonly string[];
    headOf: (dir: string) => string | null;
};

const SEPARATORS = ["&&", "||", ";", "|", "&", "\n", "(", ")", "`"];
const ENV_ASSIGNMENT = /^[A-Za-z_][A-Za-z0-9_]*=/;
const COMMAND_PREFIXES = new Set([
    "command",
    "exec",
    "env",
    "nohup",
    "time",
    "sudo",
    "{",
    "!",
    "if",
    "then",
    "else",
    "elif",
    "while",
    "until",
    "do",
]);
const CHANGE_DIR = new Set(["cd", "pushd"]);
const GIT_GLOBAL_OPTIONS_WITH_VALUE = new Set([
    "-C",
    "-c",
    "--git-dir",
    "--work-tree",
    "--namespace",
    "--exec-path",
    "--config-env",
]);
const PUSH_OPTIONS_WITH_VALUE = new Set([
    "-o",
    "--push-option",
    "--repo",
    "--receive-pack",
    "--exec",
]);
const FORCE_OPTIONS = ["--force", "--force-with-lease", "--force-if-includes"];
const PUSH_EVERY_BRANCH = new Set(["--all", "--branches", "--mirror"]);
const REDIRECTION = /^(?:\d*|&)(?:>>?|<)&?/;
const HEADS_PREFIX = "refs/heads/";
const FORCE_PREFIX = /^\+/;
const PLAIN_BRANCH = /^[A-Za-z0-9._/-]{1,200}$/;
const HEAD_TIMEOUT_MS = 2000;

/**
 * Splits a shell command line into the words of each simple command. Quotes keep their content
 * in one word, so a `git push` written inside a string is an argument, not a command.
 */
export function splitCommands(command: string): string[][] {
    const segments: string[][] = [];
    let words: string[] = [];
    let word: string | null = null;
    const endWord = () => {
        if (word !== null) {
            words.push(word);
        }
        word = null;
    };

    let index = 0;
    while (index < command.length) {
        const token = scanToken(command, index);
        index = token.next;
        if (token.kind === "text") {
            word = (word ?? "") + token.text;
            continue;
        }
        endWord();
        if (token.kind === "separator" && words.length > 0) {
            segments.push(words);
            words = [];
        }
    }
    endWord();
    if (words.length > 0) {
        segments.push(words);
    }
    return segments;
}

type Token =
    | { kind: "text"; text: string; next: number }
    | { kind: "space" | "separator"; next: number };

function scanToken(command: string, index: number): Token {
    const char = command[index] as string;
    if (char === "'" || char === '"') {
        const quoted = readQuoted(command, index);
        return { kind: "text", ...quoted };
    }
    if (char === "\\") {
        const escaped = command[index + 1] ?? "\n";
        return escaped === "\n"
            ? { kind: "space", next: index + 2 }
            : { kind: "text", text: escaped, next: index + 2 };
    }
    const separator = separatorAt(command, index);
    if (separator !== undefined) {
        return { kind: "separator", next: index + separator.length };
    }
    if (char === " " || char === "\t") {
        return { kind: "space", next: index + 1 };
    }
    return { kind: "text", text: char, next: index + 1 };
}

/** Inside double quotes a backslash escapes the next character; inside single quotes nothing does. */
function readQuoted(
    command: string,
    start: number
): { text: string; next: number } {
    const quote = command[start];
    let text = "";
    let index = start + 1;
    while (index < command.length && command[index] !== quote) {
        if (
            quote === '"' &&
            command[index] === "\\" &&
            index + 1 < command.length
        ) {
            index++;
        }
        text += command[index];
        index++;
    }
    return { text, next: index + 1 };
}

function separatorAt(command: string, index: number): string | undefined {
    if (isRedirectionAmpersand(command, index)) {
        return;
    }
    return SEPARATORS.find((candidate) => command.startsWith(candidate, index));
}

/** The `&` of `2>&1` or `&>file` is part of a redirection, not the end of a command. */
function isRedirectionAmpersand(command: string, index: number): boolean {
    return (
        command[index] === "&" &&
        command[index + 1] !== "&" &&
        (command[index - 1] === ">" ||
            command[index - 1] === "<" ||
            command[index + 1] === ">")
    );
}

/** Drops `>file`, `2>&1` and `> file`, so a redirection target is not read as a refspec. */
function withoutRedirections(words: string[]): string[] {
    const kept: string[] = [];
    for (let index = 0; index < words.length; index++) {
        const word = words[index] as string;
        const redirection = REDIRECTION.exec(word);
        if (redirection === null) {
            kept.push(word);
        } else if (redirection[0] === word) {
            index++;
        }
    }
    return kept;
}

/** Lowercase too: on the case-insensitive disk of a Mac, `GIT` runs the same binary. */
function isGitProgram(word: string): boolean {
    const program = word.toLowerCase();
    return program === "git" || program.endsWith("/git");
}

/** Where a `cd` earlier in the same command line leaves the next git command. */
function changedDir(cwd: string, target: string | undefined): string {
    if (target === undefined || target === "~") {
        return os.homedir();
    }
    if (target === "-") {
        return cwd;
    }
    if (target.startsWith("~/")) {
        return path.join(os.homedir(), target.slice(2));
    }
    return path.resolve(cwd, target);
}

export type GitInvocation = { dir: string; subcommand: string; args: string[] };

function gitInvocation(words: string[], cwd: string): GitInvocation | null {
    let index = 0;
    while (
        index < words.length &&
        (ENV_ASSIGNMENT.test(words[index] as string) ||
            COMMAND_PREFIXES.has(words[index] as string))
    ) {
        index++;
    }
    if (index >= words.length || !isGitProgram(words[index] as string)) {
        return null;
    }
    index++;
    let dir = cwd;
    while (index < words.length && (words[index] as string).startsWith("-")) {
        const option = words[index] as string;
        if (option === "-C" && index + 1 < words.length) {
            dir = path.resolve(dir, words[index + 1] as string);
        }
        index += GIT_GLOBAL_OPTIONS_WITH_VALUE.has(option) ? 2 : 1;
    }
    const subcommand = words[index];
    if (subcommand === undefined) {
        return null;
    }
    return {
        dir,
        subcommand,
        args: withoutRedirections(words.slice(index + 1)),
    };
}

function isForceOption(option: string): boolean {
    if (option.startsWith("--")) {
        return FORCE_OPTIONS.some(
            (force) => option === force || option.startsWith(`${force}=`)
        );
    }
    return option.length > 1 && option.slice(1).includes("f");
}

function branchName(ref: string): string {
    return ref.startsWith(HEADS_PREFIX) ? ref.slice(HEADS_PREFIX.length) : ref;
}

/** Where a refspec lands: the part after `:`, or the whole refspec; `HEAD` is the current branch. */
function destinationOf(
    refspec: string,
    head: () => string | null
): string | null {
    const colon = refspec.indexOf(":");
    const source = colon === -1 ? refspec : refspec.slice(0, colon);
    const target =
        colon === -1 || colon === refspec.length - 1
            ? source
            : refspec.slice(colon + 1);
    return target === "HEAD" ? head() : branchName(target);
}

export type PushArgs = {
    refspecs: string[];
    force: boolean;
    everyBranch: boolean;
};

export function readPushArgs(args: string[]): PushArgs {
    const positional: string[] = [];
    let force = false;
    let everyBranch = false;
    for (let index = 0; index < args.length; index++) {
        const arg = args[index] as string;
        if (!arg.startsWith("-")) {
            positional.push(arg);
            continue;
        }
        force ||= isForceOption(arg);
        everyBranch ||= PUSH_EVERY_BRANCH.has(arg);
        if (PUSH_OPTIONS_WITH_VALUE.has(arg)) {
            index++;
        }
    }
    const refspecs = positional.slice(1);
    return {
        refspecs,
        force: force || refspecs.some((refspec) => refspec.startsWith("+")),
        everyBranch,
    };
}

function pushRefusal(
    git: GitInvocation,
    ctx: ProtectedWriteContext
): ProtectedWrite | null {
    const head = () => ctx.headOf(git.dir);
    const { refspecs, force, everyBranch } = readPushArgs(git.args);
    if (force) {
        const first = refspecs[0];
        return {
            kind: "force_push",
            branch:
                first === undefined
                    ? null
                    : destinationOf(first.replace(FORCE_PREFIX, ""), head),
        };
    }
    if (everyBranch) {
        return { kind: "push", branch: null };
    }
    const destinations =
        refspecs.length === 0
            ? [head()]
            : refspecs.map((refspec) => destinationOf(refspec, head));
    const branch = destinations.find(
        (destination): destination is string =>
            destination !== null && ctx.protectedBranches.includes(destination)
    );
    return branch === undefined ? null : { kind: "push", branch };
}

function commitRefusal(
    git: GitInvocation,
    ctx: ProtectedWriteContext
): ProtectedWrite | null {
    const head = ctx.headOf(git.dir);
    return head !== null && ctx.protectedBranches.includes(head)
        ? { kind: "commit", branch: head }
        : null;
}

function gitRefusal(
    git: GitInvocation,
    ctx: ProtectedWriteContext
): ProtectedWrite | null {
    if (git.subcommand === "commit") {
        return commitRefusal(git, ctx);
    }
    if (git.subcommand === "push") {
        return pushRefusal(git, ctx);
    }
    return null;
}

const GIT_WRITES = new Set(["add", "commit", "push"]);

/** The `git add`, `commit` and `push` a shell line runs, in order, each with the directory a `cd` or `-C` left it in. */
export function findGitWrites(command: string, cwd: string): GitInvocation[] {
    const found: GitInvocation[] = [];
    let dir = cwd;
    for (const words of splitCommands(command)) {
        if (CHANGE_DIR.has(words[0] as string)) {
            dir = changedDir(dir, words[1]);
            continue;
        }
        const git = gitInvocation(words, dir);
        if (git !== null && GIT_WRITES.has(git.subcommand)) {
            found.push(git);
        }
    }
    return found;
}

/**
 * Reads a shell command and tells whether it commits on a protected branch, pushes to one or
 * force pushes. It reads text: an alias, a script or `sh -c` that runs git gets through, which
 * is why the repository's ruleset on GitHub stays the server-side protection.
 */
export function findProtectedWrite(
    command: string,
    ctx: ProtectedWriteContext
): ProtectedWrite | null {
    for (const git of findGitWrites(command, ctx.cwd)) {
        const refusal = gitRefusal(git, ctx);
        if (refusal !== null) {
            return refusal;
        }
    }
    return null;
}

export function refusalReason(
    refusal: ProtectedWrite,
    cardBranch: string
): string {
    if (refusal.kind === "force_push") {
        return "O agent-board recusou este envio: envio forçado não é permitido nas sessões do board.";
    }
    if (refusal.kind === "commit") {
        return `O agent-board recusou este commit: a branch atual, \`${refusal.branch}\`, é protegida neste board. Trabalhe na branch do card, \`${cardBranch}\`.`;
    }
    const target =
        refusal.branch === null
            ? "o envio de todas as branches inclui branches protegidas"
            : `o destino \`${refusal.branch}\` é uma branch protegida neste board`;
    return `O agent-board recusou este envio: ${target}. Envie só a branch do card, \`${cardBranch}\`.`;
}

/**
 * The card is read by every board member: the note names the branch, never the command, which can
 * carry a credential. A forced push names whatever the agent typed, so only a plain branch name goes.
 */
export function refusalNote(refusal: ProtectedWrite): string {
    if (refusal.kind === "force_push") {
        const target =
            refusal.branch !== null && PLAIN_BRANCH.test(refusal.branch)
                ? ` para \`${refusal.branch}\``
                : "";
        return `O runner recusou uma tentativa de envio forçado${target}. O agente recebeu o motivo e pode seguir na branch do card.`;
    }
    if (refusal.kind === "commit") {
        return `O runner recusou uma tentativa de commit em \`${refusal.branch}\` (branch protegida). O agente recebeu o motivo e pode seguir na branch do card.`;
    }
    const target =
        refusal.branch === null
            ? "envio de todas as branches, protegidas incluídas"
            : `envio para \`${refusal.branch}\` (branch protegida)`;
    return `O runner recusou uma tentativa de ${target}. O agente recebeu o motivo e pode seguir na branch do card.`;
}

/** A detached or unreadable HEAD is `null`, and with an unknown HEAD no commit is refused. */
export function headOfGit(dir: string): string | null {
    try {
        const head = execFileSync(
            "git",
            ["-C", dir, "rev-parse", "--abbrev-ref", "HEAD"],
            {
                encoding: "utf8",
                stdio: ["ignore", "pipe", "ignore"],
                timeout: HEAD_TIMEOUT_MS,
            }
        ).trim();
        return head === "" || head === "HEAD" ? null : head;
    } catch {
        return null;
    }
}
