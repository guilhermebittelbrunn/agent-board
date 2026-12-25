import { execFile } from "node:child_process";
import { copyFile, mkdtemp, readFile, realpath, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
    findGitWrites,
    type GitInvocation,
    readPushArgs,
} from "./protected-branch.ts";
import { maskSecrets } from "./secret-mask.ts";

export type ScanKind = "commit" | "push";

export type ScanTarget =
    | { kind: "commit"; dir: string; replay: { dir: string; args: string[] }[] }
    | { kind: "push"; dir: string; revisions: string[] };

export type SecretFinding = {
    file: string;
    line: number;
    rule: string;
    commit: string | null;
    fingerprint: string;
};

export type ScanResult =
    | { status: "clean" }
    | { status: "leaks"; findings: SecretFinding[] }
    | { status: "error"; reason: string };

export type RunResult = {
    code: number;
    timedOut: boolean;
    stdout: string;
    stderr: string;
};

export type RunOptions = {
    cwd: string;
    env?: NodeJS.ProcessEnv;
    timeoutMs: number;
};

export type ScanDeps = {
    run: (
        file: string,
        args: string[],
        options: RunOptions
    ) => Promise<RunResult>;
    now: () => number;
};

export type ScanScope = { gitleaks: string; gitCommonDir: string };

export type GitleaksSupport =
    | { ok: true; path: string }
    | { ok: false; reason: string };

export const SCAN_BUDGET_MS = 40_000;
const SUPPORT_TIMEOUT_MS = 5000;
const GIT_TIMEOUT_MS = 5000;
const MAX_OUTPUT_BYTES = 1_048_576;
const MS_PER_SECOND = 1000;
const MAX_LISTED_FINDINGS = 5;
const MAX_FILE_LENGTH = 200;
const MAX_FINGERPRINT_LENGTH = 300;
const SHORT_COMMIT_LENGTH = 7;
const UNKNOWN_RULE = "desconhecida";
const RULE_ID = /^[A-Za-z0-9_.-]{1,100}$/;
const REVISION = /^[A-Za-z0-9._/@^~-]{1,200}$/;
const FULL_COMMIT = /^[0-9a-f]{7,64}$/i;
const UNSAFE_TEXT = /[`\p{Cc}]/gu;
const LEADING_PLUS = /^\+/;
const INTERACTIVE_ADD =
    /^-[A-Za-z]*[pien]|^--(?:patch|interactive|edit|dry-run)$/;
const COMMIT_SHORT_WITH_VALUE = new Set(["m", "F", "C", "c", "t"]);
const COMMIT_LONG_WITH_VALUE = new Set([
    "--message",
    "--file",
    "--author",
    "--date",
    "--reuse-message",
    "--reedit-message",
    "--fixup",
    "--squash",
    "--template",
    "--cleanup",
    "--trailer",
    "--pathspec-from-file",
]);

const FAILURE_REASON = {
    timeout: `o Gitleaks não respondeu em ${SCAN_BUDGET_MS / MS_PER_SECOND} s`,
    failed: "o Gitleaks terminou com erro",
    report: "o relatório do Gitleaks não pôde ser lido",
} as const;

type CommitOptions = { all: boolean; paths: string[]; includesPaths: boolean };

function readCommitOptions(args: string[]): CommitOptions {
    const options: CommitOptions = {
        all: false,
        paths: [],
        includesPaths: false,
    };
    let onlyPaths = false;
    for (let index = 0; index < args.length; index++) {
        const arg = args[index] as string;
        if (onlyPaths || !arg.startsWith("-")) {
            options.paths.push(arg);
            continue;
        }
        if (arg === "--") {
            onlyPaths = true;
        } else if (arg.startsWith("--")) {
            options.all ||= arg === "--all";
            options.includesPaths ||= arg === "--include" || arg === "--only";
            if (COMMIT_LONG_WITH_VALUE.has(arg)) {
                index++;
            }
        } else {
            index += readShortGroup(arg, options);
        }
    }
    return options;
}

/** Reads `-am`-style groups; returns how many following arguments the group consumed as a value. */
function readShortGroup(group: string, options: CommitOptions): number {
    for (let position = 1; position < group.length; position++) {
        const letter = group[position] as string;
        if (letter === "a") {
            options.all = true;
        } else if (letter === "i" || letter === "o") {
            options.includesPaths = true;
        } else if (COMMIT_SHORT_WITH_VALUE.has(letter)) {
            return position === group.length - 1 ? 1 : 0;
        }
    }
    return 0;
}

function commitReplay(
    git: GitInvocation,
    earlierAdds: { dir: string; args: string[] }[]
): { dir: string; args: string[] }[] {
    const options = readCommitOptions(git.args);
    const replay = [...earlierAdds];
    if (options.all) {
        replay.push({ dir: git.dir, args: ["-u"] });
    }
    if (options.paths.length > 0 || options.includesPaths) {
        replay.push({ dir: git.dir, args: ["--", ...options.paths] });
    }
    return replay;
}

function pushRevisions(args: string[]): string[] {
    const { refspecs, everyBranch } = readPushArgs(args);
    if (everyBranch) {
        return ["--branches"];
    }
    if (refspecs.length === 0) {
        return ["HEAD"];
    }
    const revisions = new Set<string>();
    for (const refspec of refspecs) {
        const source = refspec
            .replace(LEADING_PLUS, "")
            .split(":")[0] as string;
        if (source !== "") {
            revisions.add(
                REVISION.test(source) && !source.startsWith("-")
                    ? source
                    : "HEAD"
            );
        }
    }
    return [...revisions];
}

/** What a shell line would put in a commit or send: one target per `git commit` and `git push`. */
export function secretScanTargets(command: string, cwd: string): ScanTarget[] {
    const targets: ScanTarget[] = [];
    let adds: { dir: string; args: string[] }[] = [];
    for (const git of findGitWrites(command, cwd)) {
        if (git.subcommand === "add") {
            if (!git.args.some((arg) => INTERACTIVE_ADD.test(arg))) {
                adds.push({ dir: git.dir, args: git.args });
            }
        } else if (git.subcommand === "commit") {
            targets.push({
                kind: "commit",
                dir: git.dir,
                replay: commitReplay(git, adds),
            });
            adds = [];
        } else if (git.subcommand === "push") {
            const revisions = pushRevisions(git.args);
            if (revisions.length > 0) {
                targets.push({ kind: "push", dir: git.dir, revisions });
            }
        }
    }
    return targets;
}

function cleanText(value: string, max: number): string {
    return value.replace(UNSAFE_TEXT, "").slice(0, max);
}

/** Reads only where and which rule matched; the report's secret, match, author and e-mail are never touched. */
export function parseGitleaksReport(raw: string): SecretFinding[] | null {
    let parsed: unknown;
    try {
        parsed = JSON.parse(raw);
    } catch {
        return null;
    }
    if (!Array.isArray(parsed)) {
        return null;
    }
    const findings: SecretFinding[] = [];
    for (const entry of parsed as Record<string, unknown>[]) {
        const { File, StartLine, RuleID, Commit, Fingerprint } = entry ?? {};
        if (typeof File !== "string" || typeof StartLine !== "number") {
            continue;
        }
        findings.push({
            file: cleanText(File, MAX_FILE_LENGTH),
            line: StartLine,
            rule:
                typeof RuleID === "string" && RULE_ID.test(RuleID)
                    ? RuleID
                    : UNKNOWN_RULE,
            commit:
                typeof Commit === "string" && FULL_COMMIT.test(Commit)
                    ? Commit.slice(0, SHORT_COMMIT_LENGTH)
                    : null,
            fingerprint:
                typeof Fingerprint === "string"
                    ? cleanText(Fingerprint, MAX_FINGERPRINT_LENGTH)
                    : "",
        });
    }
    return findings;
}

async function readReport(file: string): Promise<SecretFinding[] | null> {
    try {
        return parseGitleaksReport(await readFile(file, "utf8"));
    } catch {
        return null;
    }
}

function gitleaksArgs(target: ScanTarget, reportPath: string): string[] {
    const source =
        target.kind === "commit"
            ? ["--staged"]
            : [`--log-opts=${target.revisions.join(" ")} --not --remotes`];
    return [
        "git",
        ...source,
        "--redact",
        "--no-banner",
        "--log-level",
        "error",
        "--report-format",
        "json",
        "--report-path",
        reportPath,
        ".",
    ];
}

/** The index the commit will have: a copy of the real one with the `git add` of the same line applied. */
async function replayIndex(
    {
        target,
        root,
        tmp,
        env,
    }: {
        target: Extract<ScanTarget, { kind: "commit" }>;
        root: string;
        tmp: string;
        env: NodeJS.ProcessEnv;
    },
    run: ScanDeps["run"]
): Promise<NodeJS.ProcessEnv | null> {
    if (target.replay.length === 0) {
        return env;
    }
    const located = await run(
        "git",
        [
            "-C",
            root,
            "rev-parse",
            "--path-format=absolute",
            "--git-path",
            "index",
        ],
        { cwd: root, env, timeoutMs: GIT_TIMEOUT_MS }
    );
    if (located.code !== 0) {
        return null;
    }
    const copy = path.join(tmp, "index");
    try {
        await copyFile(located.stdout.trim(), copy);
    } catch {
        return null;
    }
    const replayEnv = { ...env, GIT_INDEX_FILE: copy };
    for (const add of target.replay) {
        await run("git", ["-C", add.dir, "add", ...add.args], {
            cwd: add.dir,
            env: replayEnv,
            timeoutMs: GIT_TIMEOUT_MS,
        });
    }
    return replayEnv;
}

async function scanInside(
    target: ScanTarget,
    gitleaks: string,
    tmp: string,
    deps: ScanDeps
): Promise<ScanResult> {
    const startedAt = deps.now();
    const remaining = () => SCAN_BUDGET_MS - (deps.now() - startedAt);
    const env = process.env;
    const top = await deps.run(
        "git",
        ["-C", target.dir, "rev-parse", "--show-toplevel"],
        {
            cwd: target.dir,
            env,
            timeoutMs: GIT_TIMEOUT_MS,
        }
    );
    if (top.code !== 0) {
        return { status: "error", reason: FAILURE_REASON.failed };
    }
    const root = top.stdout.trim();
    const scanEnv =
        target.kind === "commit"
            ? await replayIndex({ target, root, tmp, env }, deps.run)
            : env;
    if (scanEnv === null) {
        return { status: "error", reason: FAILURE_REASON.failed };
    }
    const reportPath = path.join(tmp, "report.json");
    const result = await deps.run(gitleaks, gitleaksArgs(target, reportPath), {
        cwd: root,
        env: scanEnv,
        timeoutMs: Math.max(remaining(), 1),
    });
    if (result.timedOut) {
        return { status: "error", reason: FAILURE_REASON.timeout };
    }
    if (result.code === 0) {
        return result.stderr.trim() === ""
            ? { status: "clean" }
            : { status: "error", reason: FAILURE_REASON.failed };
    }
    const findings = await readReport(reportPath);
    if (findings === null) {
        return { status: "error", reason: FAILURE_REASON.report };
    }
    return findings.length > 0
        ? { status: "leaks", findings }
        : { status: "error", reason: FAILURE_REASON.failed };
}

/**
 * Whether the report decides, not the exit code: Gitleaks also exits 1 on a fatal error, and exits
 * 0 with an empty report when `git log` itself fails, so a silent stderr is part of "clean".
 */
export async function scanTarget(
    target: ScanTarget,
    gitleaks: string,
    deps: ScanDeps
): Promise<ScanResult> {
    const tmp = await mkdtemp(path.join(os.tmpdir(), "runner-secret-scan-"));
    try {
        return await scanInside(target, gitleaks, tmp, deps);
    } finally {
        await rm(tmp, { recursive: true, force: true });
    }
}

async function realDir(dir: string): Promise<string | null> {
    try {
        return await realpath(dir);
    } catch {
        return null;
    }
}

export async function isCardRepository(
    dir: string,
    gitCommonDir: string,
    run: ScanDeps["run"]
): Promise<boolean> {
    const found = await run(
        "git",
        ["-C", dir, "rev-parse", "--path-format=absolute", "--git-common-dir"],
        { cwd: dir, timeoutMs: GIT_TIMEOUT_MS }
    );
    if (found.code !== 0) {
        return false;
    }
    const [actual, expected] = await Promise.all([
        realDir(found.stdout.trim()),
        realDir(gitCommonDir),
    ]);
    return actual !== null && actual === expected;
}

/**
 * The hook runs outside the session's sandbox, and `git add` and Gitleaks run the clean filters,
 * textconv and fsmonitor of the repository's config. Only the card's clone, whose `config` the
 * sandbox keeps read-only, is scanned; a repository the agent created elsewhere goes unscanned.
 */
export async function scanCardRepository(
    target: ScanTarget,
    scope: ScanScope,
    deps: ScanDeps
): Promise<ScanResult> {
    const inCard = (dir: string) =>
        isCardRepository(dir, scope.gitCommonDir, deps.run);
    if (!(await inCard(target.dir))) {
        return { status: "clean" };
    }
    if (target.kind === "push") {
        return scanTarget(target, scope.gitleaks, deps);
    }
    const replay: { dir: string; args: string[] }[] = [];
    for (const add of target.replay) {
        if (await inCard(add.dir)) {
            replay.push(add);
        }
    }
    return scanTarget({ ...target, replay }, scope.gitleaks, deps);
}

export function runQuietly(
    file: string,
    args: string[],
    options: RunOptions
): Promise<RunResult> {
    return new Promise((resolve) => {
        execFile(
            file,
            args,
            {
                cwd: options.cwd,
                env: options.env,
                timeout: options.timeoutMs,
                maxBuffer: MAX_OUTPUT_BYTES,
                encoding: "utf8",
            },
            (error, stdout, stderr) => {
                const code = error === null ? 0 : error.code;
                resolve({
                    code: typeof code === "number" ? code : -1,
                    timedOut: error?.killed === true,
                    stdout,
                    stderr,
                });
            }
        );
    });
}

function placeOf(finding: SecretFinding, withCommit: boolean): string {
    const where = `\`${finding.file}:${finding.line}\``;
    return withCommit && finding.commit !== null
        ? `\`${finding.commit}\` ${where}`
        : where;
}

function listed(findings: SecretFinding[], withCommit: boolean): string[] {
    const items = findings
        .slice(0, MAX_LISTED_FINDINGS)
        .map((finding) => placeOf(finding, withCommit));
    const rest = findings.length - items.length;
    return rest > 0 ? [...items, `e outros ${rest}`] : items;
}

export function secretRefusalReason(
    kind: ScanKind,
    findings: SecretFinding[]
): string {
    const lines = findings.slice(0, MAX_LISTED_FINDINGS).map((finding) => {
        const fingerprint =
            finding.fingerprint === ""
                ? ""
                : `, fingerprint \`${finding.fingerprint}\``;
        return `- ${placeOf(finding, kind === "push")} (regra \`${finding.rule}\`${fingerprint})`;
    });
    const rest = findings.length - lines.length;
    if (rest > 0) {
        lines.push(`- e outros ${rest}`);
    }
    const allow =
        "Se for falso positivo, ponha o comentário `gitleaks:allow` na linha ou a fingerprint num `.gitleaksignore` na raiz do repositório.";
    if (kind === "commit") {
        return [
            "O agent-board recusou este commit: o Gitleaks encontrou possível segredo em",
            ...lines,
            `Tire o valor do arquivo (use um marcador ou uma variável de ambiente), rode \`git add\` de novo e repita o commit. ${allow}`,
        ].join("\n");
    }
    return [
        "O agent-board recusou este envio: o Gitleaks encontrou possível segredo em commits que ainda não foram enviados",
        ...lines,
        `O valor já está num commit que ainda não foi enviado. Tire-o do arquivo e refaça esses commits antes de enviar (por exemplo, \`git commit --amend\` quando é o último). ${allow}`,
    ].join("\n");
}

export function secretRefusalNote(
    kind: ScanKind,
    findings: SecretFinding[]
): string {
    const where = listed(findings, kind === "push").join(", ");
    const note =
        kind === "commit"
            ? `O runner recusou um commit: possível segredo em ${where}. O valor não saiu da máquina; o agente recebeu o motivo para corrigir.`
            : `O runner recusou um envio: possível segredo num commit ainda não enviado, em ${where}. O valor não saiu da máquina; o agente recebeu o motivo para corrigir.`;
    return maskSecrets(note);
}

export function scanFailureNote(kind: ScanKind, reason: string): string {
    const what = kind === "commit" ? "este commit" : "este envio";
    return `O runner não conseguiu varrer ${what} atrás de segredo (${reason}) e deixou seguir. O job de CI, se houver, continua valendo.`;
}

/** Asked once at the start of a session: the binary on `PATH` and its `git` subcommand. */
export async function gitleaksSupport(deps: {
    find: (bin: string) => string | null;
    run: ScanDeps["run"];
}): Promise<GitleaksSupport> {
    const found = deps.find("gitleaks");
    if (found === null) {
        return {
            ok: false,
            reason: "o Gitleaks não está no PATH desta máquina; instale com `brew install gitleaks` (macOS) ou pelo binário do release (Linux)",
        };
    }
    const help = await deps.run(found, ["git", "--help"], {
        cwd: os.tmpdir(),
        timeoutMs: SUPPORT_TIMEOUT_MS,
    });
    return help.code === 0
        ? { ok: true, path: found }
        : {
              ok: false,
              reason: "o Gitleaks desta máquina não tem o subcomando `git`; atualize para a versão 8 ou mais nova",
          };
}
