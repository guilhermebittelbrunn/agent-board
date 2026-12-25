import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { chmod, mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { createInterface } from "node:readline";
import type { RunnerExit, RunnerJob } from "@repo/kanban-contract";
import { createActivityLog } from "./activity.ts";
import { ApiError, type RunnerApi } from "./api.ts";
import { ensurePrivateDir, runnerPaths } from "./config.ts";
import {
    fetchOrigin,
    removeWorktreePlan,
    repositoryUrl,
    runGit,
    runGitSteps,
    worktreePlan,
} from "./git.ts";
import { isSafeJob } from "./job.ts";
import {
    type Leftover,
    markKeptWorktree,
    releaseBranchWorktrees,
    sweepKeptWorktrees,
    sweepLeftoverRuns,
    unmarkKeptWorktree,
    writeAgentPid,
    writeRunFile,
    writeRunnerPid,
    writeVerifyPid,
} from "./leftovers.ts";
import { withRepoLock } from "./repo-lock.ts";
import {
    failureSummary,
    formatElapsed,
    jobLabel,
    type RunnerIdentity,
    redactHome,
    runnerClosesStage,
    type SecretScanState,
    startNote,
} from "./report.ts";
import {
    findOnPath,
    type JobSandbox,
    onPath,
    type SandboxSupport,
    sandboxOf,
    sandboxSettings,
    sandboxSupport,
} from "./sandbox.ts";
import {
    type GitleaksSupport,
    gitleaksSupport,
    runQuietly,
    type ScanScope,
} from "./secret-scan.ts";
import {
    type AgentPermissions,
    buildAgentArgs,
    buildAgentEnv,
    deniedTools,
    mcpConfig,
    nodeHookCommand,
    protectedBranchHookConfig,
    readAllowList,
    readDenyList,
    secretScanOf,
    sessionSettings,
    UPLOAD_COMMAND,
    uploadScript,
    verifyEnv,
    withRunBin,
} from "./session.ts";
import { createSessionLog, type SessionLog } from "./session-log.ts";
import { provideStageCommand } from "./stage-command.ts";
import { GATE_CONFIG_FILE, openStageGate } from "./stage-gate-server.ts";
import {
    type HeartbeatAnswer,
    type SupervisorResult,
    superviseAgent,
} from "./supervisor.ts";

export type AgentCommand = { command: string; args: string[] };

export type JobContext = {
    apiUrl: string;
    runner: RunnerIdentity;
    home: string;
    repoBase: string;
    agent: AgentCommand;
    permissions: AgentPermissions;
    keepWorktrees: boolean;
    api: RunnerApi;
    log: (line: string) => void;
    /** Runs this process is running now; the leftover sweep never touches them. */
    liveRuns?: ReadonlySet<string>;
    signal: AbortSignal;
    /** Set when the machine cannot run the stage; the run is closed as failed with this text. */
    blockedReason?: string;
    heartbeatIntervalMs?: number;
    killGraceMs?: number;
    /** Whether this machine runs the Claude Code sandbox; tests answer without looking. */
    checkSandbox?: () => SandboxSupport;
    /** Whether this machine has a Gitleaks that can scan; tests answer without looking. */
    checkGitleaks?: () => Promise<GitleaksSupport>;
};

export type JobResult = {
    exit: RunnerExit;
    turns: number;
    durationMs: number;
    revoked: boolean;
};

const COST_DECIMALS = 4;
const PRIVATE_FILE_MODE = 0o600;
const PROTECTED_BRANCH_HOOK = path.join(
    import.meta.dirname,
    "protected-branch-hook.ts"
);
const STAGE_GATE_HOOK = path.join(import.meta.dirname, "stage-gate-hook.ts");
/** Room on top of the command for killing it and reporting the result. */
const GATE_HOOK_MARGIN_SECONDS = 120;
const PRIVATE_EXECUTABLE_MODE = 0o700;
const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const PROGRESS_EVERY_MS = 60_000;
const LINE_BREAK = /\r?\n/;

class StepFailed extends Error {}

/** The board sent a job this runner does not know how to run safely; only an update fixes it. */
class JobRejected extends Error {}

/** The board asks for the sandbox and this runner cannot give it; trying again changes nothing. */
class SandboxUnavailable extends Error {}

const SKIP_WITH_SANDBOX =
    "O board pede sandbox e este runner roda com --dangerously-skip-permissions; inicie o runner sem essa opção.";

/** `--dangerously-skip-permissions` would run a command the sandbox refuses outside it, without asking. */
function assertSandboxReady(sandbox: JobSandbox, ctx: JobContext): void {
    if (!sandbox.enabled) {
        return;
    }
    if (ctx.permissions.mode === "skip") {
        throw new SandboxUnavailable(SKIP_WITH_SANDBOX);
    }
    const support = (
        ctx.checkSandbox ?? (() => sandboxSupport(process.platform, onPath))
    )();
    if (!support.ok) {
        throw new SandboxUnavailable(support.reason);
    }
}

function assertNotInterrupted(ctx: Pick<JobContext, "signal">): void {
    if (ctx.signal.aborted) {
        throw new StepFailed("Interrompida antes de a sessão começar.");
    }
}

const RUN_TAG_LENGTH = 6;

/** Every line of a run carries its card and short run id, so stages running at once read apart. */
export const runLog =
    (
        log: (line: string) => void,
        job: Pick<RunnerJob, "runId" | "kind" | "slug">
    ) =>
    (line: string): void => {
        const label = {
            discovery: "descoberta",
            audit: "auditoria",
            setup: "preparo",
            card: job.slug,
        }[job.kind];
        log(`[${label} · ${job.runId.slice(0, RUN_TAG_LENGTH)}] ${line}`);
    };

function runShell(
    command: string,
    cwd: string,
    env: NodeJS.ProcessEnv,
    log: (line: string) => void
): Promise<number> {
    return new Promise((resolve) => {
        const child = spawn("sh", ["-c", command], {
            cwd,
            env,
            stdio: ["ignore", "pipe", "pipe"],
        });
        for (const stream of [child.stdout, child.stderr]) {
            createInterface({ input: stream }).on("line", (line) => {
                if (line.trim() !== "") {
                    log(`  ${line}`);
                }
            });
        }
        child.on("error", () => resolve(1));
        child.on("close", (code) => resolve(code ?? 1));
    });
}

async function git(args: string[], cwd: string): Promise<void> {
    const result = await runGit({ args, cwd });
    if (result.code !== 0) {
        throw new StepFailed(
            `git ${args[0]}: ${result.stderr.trim().split("\n").at(-1) ?? ""}`
        );
    }
}

async function addWorktree(
    job: RunnerJob,
    ctx: JobContext,
    worktreeDir: string,
    repoDir: string
): Promise<void> {
    const paths = runnerPaths(ctx.home);
    if (existsSync(path.join(repoDir, ".git"))) {
        const fetched = await fetchOrigin(repoDir);
        if (fetched.code !== 0) {
            throw new StepFailed(
                `git fetch: ${fetched.stderr.trim().split("\n").at(-1) ?? ""}`
            );
        }
    } else {
        await mkdir(path.dirname(repoDir), { recursive: true, mode: 0o700 });
        await git(
            [
                "clone",
                repositoryUrl(
                    ctx.repoBase,
                    job.repository.owner,
                    job.repository.name
                ),
                repoDir,
            ],
            path.dirname(repoDir)
        );
    }
    const detached = job.kind === "discovery";
    const remoteHasBranch =
        !detached &&
        (
            await runGit({
                args: [
                    "rev-parse",
                    "--verify",
                    "--quiet",
                    `refs/remotes/origin/${job.branch}`,
                ],
                cwd: repoDir,
            })
        ).code === 0;
    if (!detached) {
        await releaseBranchWorktrees({
            repoDir,
            worktreesDir: paths.worktrees,
            runsDir: paths.runs,
            branch: job.branch,
            liveRuns: ctx.liveRuns,
        });
    }
    const added = await runGitSteps(
        worktreePlan({
            repoDir,
            worktreeDir,
            branch: job.branch,
            baseBranch: job.repository.baseBranch,
            remoteHasBranch,
            detached,
        })
    );
    if (added.code !== 0) {
        throw new StepFailed(
            `git worktree: ${added.stderr.trim().split("\n").at(-1) ?? ""}`
        );
    }
}

const repoDirOf = (job: RunnerJob, ctx: JobContext): string =>
    path.join(
        runnerPaths(ctx.home).repos,
        job.repository.owner,
        job.repository.name
    );

const WORKTREE_GONE =
    "O worktree da sessão anterior não existe mais nesta máquina; rode a etapa de novo.";

/** A continuation reuses the folder the previous run kept; it must still be there and on the card's branch. */
async function resumeWorktree(
    job: RunnerJob,
    ctx: JobContext,
    worktreeDir: string
): Promise<string> {
    const repoDir = repoDirOf(job, ctx);
    if (!(existsSync(worktreeDir) && existsSync(path.join(repoDir, ".git")))) {
        throw new StepFailed(WORKTREE_GONE);
    }
    const head = await runGit({
        args: ["rev-parse", "--abbrev-ref", "HEAD"],
        cwd: worktreeDir,
    });
    if (head.code !== 0 || head.stdout.trim() !== job.branch) {
        throw new StepFailed(WORKTREE_GONE);
    }
    return repoDir;
}

/** Drops a worktree from its repository's registry and from disk. */
export async function removeWorktree(
    repoDir: string,
    worktreeDir: string
): Promise<void> {
    await withRepoLock(`${repoDir}.lock`, () =>
        runGitSteps(removeWorktreePlan(repoDir, worktreeDir))
    ).catch(() => null);
    await rm(worktreeDir, { recursive: true, force: true });
}

async function prepareWorktree(
    job: RunnerJob,
    ctx: JobContext,
    worktreeDir: string
): Promise<string> {
    const repoDir = repoDirOf(job, ctx);
    try {
        await withRepoLock(`${repoDir}.lock`, () =>
            addWorktree(job, ctx, worktreeDir, repoDir)
        );
    } catch (error) {
        throw error instanceof StepFailed
            ? error
            : new StepFailed((error as Error).message);
    }
    return repoDir;
}

type SessionOutcome = {
    exit: RunnerExit;
    turns: number;
    sessionId: string | null;
    detail: string | null;
    revoked: boolean;
    usageResetAt: string | null;
    /** `null` when the session never opened. */
    sandboxed: boolean | null;
};

type RunDirs = { worktreeDir: string; runDir: string; logsDir: string };

const tellBoard = (ctx: Pick<JobContext, "log">) => (error: Error) =>
    ctx.log(`o board não recebeu o aviso: ${error.message}`);

const elapsed = (startedAt: number): string =>
    formatElapsed(Date.now() - startedAt);

/**
 * Closes on the board the stages of runs a runner died in before it could (a duplicated or
 * second Ctrl+C, `kill -9`, the machine going down). Without this the card stays in "running"
 * until the stage deadline. The run's own token is used, so it works even after the runner was
 * registered again; a token already past its deadline is refused and the board's timeout wins.
 */
export async function reportLeftovers(
    leftovers: Leftover[],
    ctx: Pick<JobContext, "api" | "runner" | "log">
): Promise<void> {
    for (const { runId, run } of leftovers) {
        ctx.log(`limpou o resto da execução interrompida ${runId}`);
        if (run === null) {
            continue;
        }
        await ctx.api
            .tool(run.runToken, "complete_stage", {
                cardId: run.cardId,
                stage: run.stageKey,
                outcome: "failed",
                summary: failureSummary(
                    run,
                    run.runner ?? ctx.runner,
                    "interrupted",
                    {
                        detail: "O runner foi encerrado antes de avisar o board, e a limpeza feita depois nesta máquina fechou a etapa.",
                    }
                ),
            })
            .then(() =>
                ctx.log(
                    `avisou o board: ${jobLabel(run)} ficou como falha (interrompida)`
                )
            )
            .catch(tellBoard(ctx));
    }
}

function describeRepoDeny(deny: string[]): string {
    if (deny.length === 0) {
        return "permissions.deny do repositório: nenhuma regra";
    }
    const count =
        deny.length === 1
            ? "1 regra aplicada"
            : `${deny.length} regras aplicadas`;
    return `permissions.deny do repositório: ${count} (${deny.join(", ")})`;
}

export async function resolvePermissions(
    ctx: Pick<JobContext, "permissions" | "log">,
    worktreeDir: string
): Promise<AgentPermissions> {
    const deny = await readDenyList(worktreeDir);
    ctx.log(describeRepoDeny(deny));
    if (ctx.permissions.mode === "skip") {
        return { mode: "skip", deny };
    }
    const allow = await readAllowList(worktreeDir);
    if (allow.length === 0) {
        ctx.log(
            "aviso: o repositório não tem permissions.allow em .claude/settings.json; fora edição, git commit/push e as ferramentas do board, os comandos vão ser recusados"
        );
    }
    return { mode: "acceptEdits", allow, deny };
}

async function logStageCommand(
    job: RunnerJob,
    ctx: JobContext,
    worktreeDir: string
): Promise<void> {
    const base = job.repository.baseBranch;
    const source = await provideStageCommand({
        worktreeDir,
        command: job.command,
        baseBranch: base,
    });
    if (source === "base") {
        ctx.log(
            `${job.command} não existe na branch ${job.branch}; a sessão usa o de origin/${base}`
        );
    } else if (source === "missing") {
        ctx.log(
            `aviso: ${job.command} não existe na branch ${job.branch} nem em origin/${base}; a sessão vai receber o nome como texto livre`
        );
    }
}

async function writeUploadScript(
    job: RunnerJob,
    ctx: JobContext,
    dirs: RunDirs
): Promise<string> {
    const binDir = path.join(dirs.runDir, "bin");
    await mkdir(binDir, { recursive: true, mode: PRIVATE_EXECUTABLE_MODE });
    const file = path.join(binDir, UPLOAD_COMMAND);
    await writeFile(
        file,
        uploadScript(ctx.apiUrl, job.runToken, job.stageKey),
        { mode: PRIVATE_EXECUTABLE_MODE }
    );
    await chmod(file, PRIVATE_EXECUTABLE_MODE);
    return binDir;
}

/** The protected branch hook's config and the `--settings` file that runs it, both beside `mcp.json`. */
async function writeSessionSettings(
    job: RunnerJob,
    ctx: JobContext,
    dirs: RunDirs,
    {
        sandbox,
        secretScan,
    }: {
        sandbox: object | null;
        secretScan: ScanScope | null;
    }
): Promise<string> {
    const configFile = path.join(dirs.runDir, "protected-branch.json");
    await writeFile(
        configFile,
        JSON.stringify(protectedBranchHookConfig(job, ctx.apiUrl, secretScan)),
        { mode: PRIVATE_FILE_MODE }
    );
    const settingsFile = path.join(dirs.runDir, "settings.json");
    const command = nodeHookCommand(
        process.execPath,
        PROTECTED_BRANCH_HOOK,
        configFile
    );
    const gate =
        job.verify && sandbox === null
            ? {
                  command: nodeHookCommand(
                      process.execPath,
                      STAGE_GATE_HOOK,
                      path.join(dirs.runDir, GATE_CONFIG_FILE)
                  ),
                  timeoutSeconds:
                      job.verify.timeoutMinutes * SECONDS_PER_MINUTE +
                      GATE_HOOK_MARGIN_SECONDS,
              }
            : null;
    await writeFile(
        settingsFile,
        JSON.stringify(sessionSettings(command, sandbox, gate)),
        {
            mode: PRIVATE_FILE_MODE,
        }
    );
    return settingsFile;
}

type SecretScanSession = { note: SecretScanState; gitleaks: string | null };

/** Only a card's session scans; a missing Gitleaks switches the scan off for the stage and the note says why. */
async function secretScanSession(
    job: RunnerJob,
    ctx: JobContext
): Promise<SecretScanSession> {
    if (job.kind !== "card") {
        return { note: { state: "on" }, gitleaks: null };
    }
    if (!secretScanOf(job).enabled) {
        return { note: { state: "off" }, gitleaks: null };
    }
    const support = await (
        ctx.checkGitleaks ??
        (() => gitleaksSupport({ find: findOnPath, run: runQuietly }))
    )();
    if (support.ok) {
        return { note: { state: "on" }, gitleaks: support.path };
    }
    ctx.log(
        `aviso: varredura de segredo desligada nesta etapa: ${support.reason}`
    );
    return {
        note: { state: "unavailable", reason: support.reason },
        gitleaks: null,
    };
}

/** Opened only for a stage this runner measures; `null` leaves the session as it always was. */
function openGate({
    job,
    ctx,
    dirs,
    turns,
}: {
    job: RunnerJob;
    ctx: JobContext;
    dirs: RunDirs;
    turns: () => number;
}) {
    // With the sandbox on, the command would run outside it over files the session wrote.
    if (!job.verify || sandboxOf(job).enabled) {
        return null;
    }
    return openStageGate({
        verify: job.verify,
        deadlineAt: new Date(job.deadlineAt),
        worktreeDir: dirs.worktreeDir,
        runDir: dirs.runDir,
        env: verifyEnv(process.env),
        report: async (verification) => {
            const answer = await ctx.api.reportVerification(
                job.runId,
                turns(),
                verification
            );
            if (!answer.active) {
                throw new Error("a execução já foi encerrada");
            }
        },
        log: ctx.log,
        onSpawn: (pid) => {
            writeVerifyPid(dirs.runDir, pid).catch(() => null);
        },
    });
}

/** Install, MCP config and the agent session, in the worktree that is already on the branch. */
async function runSession(
    job: RunnerJob,
    ctx: JobContext,
    dirs: RunDirs,
    { repoDir, sessionLog }: { repoDir: string; sessionLog: SessionLog }
): Promise<SessionOutcome> {
    const sandbox = sandboxOf(job);
    const secretScan = await secretScanSession(job, ctx);
    if (job.kind === "card") {
        await ctx.api
            .tool(job.runToken, "post_update", {
                cardId: job.cardId,
                stage: job.stageKey,
                markdown: startNote(
                    job,
                    ctx.runner,
                    sandbox.enabled,
                    secretScan.note
                ),
            })
            .catch(tellBoard(ctx));
    }

    const baseEnv = buildAgentEnv(process.env, job, ctx.apiUrl);
    const env =
        job.kind === "card"
            ? withRunBin(baseEnv, await writeUploadScript(job, ctx, dirs))
            : baseEnv;
    if (job.install !== null && !job.resume) {
        ctx.log(`instalando dependências: ${job.install}`);
        if (
            (await runShell(job.install, dirs.worktreeDir, env, ctx.log)) !== 0
        ) {
            throw new StepFailed("A instalação do environment.install falhou.");
        }
    }

    const mcpFile = path.join(dirs.runDir, "mcp.json");
    await writeFile(
        mcpFile,
        JSON.stringify(mcpConfig(ctx.apiUrl, job.runToken)),
        {
            mode: PRIVATE_FILE_MODE,
        }
    );
    const gitCommonDir = path.join(repoDir, ".git");
    const settingsFile = await writeSessionSettings(job, ctx, dirs, {
        sandbox: sandbox.enabled
            ? sandboxSettings({
                  home: ctx.home,
                  runDir: dirs.runDir,
                  gitCommonDir,
                  apiUrl: ctx.apiUrl,
                  allowedDomains: sandbox.allowedDomains,
              })
            : null,
        secretScan:
            secretScan.gitleaks === null
                ? null
                : { gitleaks: secretScan.gitleaks, gitCommonDir },
    });
    if (job.kind === "card") {
        await logStageCommand(job, ctx, dirs.worktreeDir);
    }
    const permissions = await resolvePermissions(ctx, dirs.worktreeDir);
    sessionLog.setDenyRules({
        runner: deniedTools(job, ctx.home),
        repository: permissions.deny ?? [],
    });
    const activity = createActivityLog(dirs.worktreeDir);
    const sessionStartedAt = Date.now();
    let lastProgressAt = sessionStartedAt;
    ctx.log(
        `sessão do claude começou · log completo em ${path.join(dirs.logsDir, `${job.runId}.jsonl`)}`
    );

    let lastTurns = 0;
    const gate = await openGate({
        job,
        ctx,
        dirs,
        turns: () => lastTurns,
    });
    let revoked = false;
    const supervised = superviseAgent({
        command: ctx.agent.command,
        args: [
            ...ctx.agent.args,
            ...buildAgentArgs(job, mcpFile, permissions, {
                settingsPath: settingsFile,
                runnerHome: ctx.home,
            }),
        ],
        cwd: dirs.worktreeDir,
        env,
        maxTurns: job.maxTurns,
        deadlineAt: new Date(job.deadlineAt),
        heartbeat: async (current): Promise<HeartbeatAnswer> => {
            lastTurns = current;
            if (Date.now() - lastProgressAt >= PROGRESS_EVERY_MS) {
                lastProgressAt = Date.now();
                ctx.log(
                    `em andamento: ${jobLabel(job)} · ${current}/${job.maxTurns} turnos · ${elapsed(sessionStartedAt)}`
                );
            }
            try {
                const batch = sessionLog.pending();
                const answer = await ctx.api.heartbeat(
                    job.runId,
                    current,
                    batch,
                    sessionLog.denialCount()
                );
                if (batch) {
                    sessionLog.ack(answer.sessionSeq, batch);
                }
                return answer;
            } catch (error) {
                if (
                    error instanceof ApiError &&
                    error.code === "RUNNER_REVOKED"
                ) {
                    revoked = true;
                    return { revoked: true };
                }
                throw error;
            }
        },
        logFile: path.join(dirs.logsDir, `${job.runId}.jsonl`),
        signal: ctx.signal,
        onLine: (line) => {
            for (const described of activity.describe(line)) {
                ctx.log(described);
            }
            sessionLog.observe(line);
        },
        onStderr: (text) => {
            for (const line of text.split(LINE_BREAK)) {
                if (line.trim() !== "") {
                    ctx.log(`  ! ${line.trim()}`);
                }
            }
        },
        onSpawn: (pid) => {
            writeAgentPid(dirs.runDir, pid).catch(() => null);
        },
        heartbeatIntervalMs: ctx.heartbeatIntervalMs,
        killGraceMs: ctx.killGraceMs,
    });
    // The command outlives the session when the stage stops in the middle of a verification.
    const result = await supervised.finally(() => gate?.shutdown());
    if (result.costUsd !== null) {
        ctx.log(
            `custo informado pela sessão: US$ ${result.costUsd.toFixed(COST_DECIMALS)}`
        );
    }
    if (result.logFailure !== null) {
        ctx.log(
            `etapa interrompida: não deu para gravar o log da sessão (${result.logFailure})${diskFullHint(result.logFailure)}`
        );
    }
    const failedExit =
        result.exit === "exited" &&
        result.exitCode !== null &&
        result.exitCode !== 0;
    const usageResetAt = result.usageLimit?.resetAt ?? null;
    return {
        exit: result.exit,
        turns: result.turns,
        sessionId: result.sessionId,
        detail: stageDetail(result, failedExit, usageResetAt),
        revoked,
        usageResetAt,
        sandboxed: sandbox.enabled,
    };
}

function diskFullHint(logFailure: string): string {
    return logFailure === "ENOSPC" ? "; o disco desta máquina está cheio" : "";
}

function stageDetail(
    result: SupervisorResult,
    failedExit: boolean,
    usageResetAt: string | null
): string | null {
    if (result.logFailure !== null) {
        return `O runner não conseguiu gravar o log da sessão (${result.logFailure})${diskFullHint(result.logFailure)}.`;
    }
    if (failedExit) {
        return `Código de saída ${result.exitCode}.`;
    }
    return usageLimitDetail(result.exit, usageResetAt);
}

function usageLimitDetail(
    exit: RunnerExit,
    usageResetAt: string | null
): string | null {
    if (exit !== "usage_limited") {
        return null;
    }
    return usageResetAt === null
        ? "A mensagem não disse quando o limite volta."
        : `O limite volta em ${new Date(usageResetAt).toLocaleString("pt-BR")}.`;
}

function outcomeOfFailure(
    error: unknown,
    ctx: JobContext,
    aborted: boolean
): SessionOutcome {
    const base = {
        turns: 0,
        sessionId: null,
        revoked: false,
        usageResetAt: null,
        sandboxed: null,
    };
    if (error instanceof SandboxUnavailable) {
        return { ...base, exit: "sandbox_unavailable", detail: error.message };
    }
    if (error instanceof JobRejected) {
        return { ...base, exit: "rejected", detail: error.message };
    }
    if (error instanceof StepFailed) {
        return {
            ...base,
            exit: aborted ? "interrupted" : "error",
            detail: error.message,
        };
    }
    ctx.log(`erro: ${(error as Error).message}`);
    return { ...base, exit: "error", detail: "Erro inesperado no runner." };
}

/** The folder of a card stage that hit the turn limit with a session to resume; every other end removes it. */
function keptRepoDirOf(
    job: RunnerJob,
    outcome: SessionOutcome,
    repoDir: string | null
): string | null {
    return outcome.exit === "turn_limit" &&
        job.kind === "card" &&
        outcome.sessionId !== null
        ? repoDir
        : null;
}

const openWorktree = (job: RunnerJob, ctx: JobContext, worktreeDir: string) =>
    job.resume
        ? resumeWorktree(job, ctx, worktreeDir)
        : prepareWorktree(job, ctx, worktreeDir);

/** The folder a continuation is about to use is unmarked first, so the sweep never removes it from under the run. */
async function sweepBeforeRun(
    job: RunnerJob,
    ctx: JobContext,
    paths: ReturnType<typeof runnerPaths>,
    worktreeId: string
): Promise<void> {
    const liveRuns = ctx.liveRuns ?? new Set<string>();
    if (job.resume) {
        await unmarkKeptWorktree(paths.kept, worktreeId);
    }
    await reportLeftovers(await sweepLeftoverRuns(paths, liveRuns), ctx);
    await sweepKeptWorktrees(paths, Date.now(), removeWorktree);
}

/** Marks the folder for a continuation, or removes it unless the runner was told to keep every worktree. */
async function settleWorktree(input: {
    keptRepoDir: string | null;
    repoDir: string | null;
    keepAll: boolean;
    keptDir: string;
    worktreeId: string;
    worktreeDir: string;
}): Promise<void> {
    if (input.keptRepoDir !== null) {
        await markKeptWorktree(input.keptDir, input.worktreeId, {
            repoDir: input.keptRepoDir,
            keptAt: new Date().toISOString(),
        });
    } else if (!input.keepAll && input.repoDir !== null) {
        await removeWorktree(input.repoDir, input.worktreeDir);
    }
}

/**
 * Runs one claimed stage from start to end. Whatever happens, the board hears back: the
 * runner closes the stage as failed when the agent could not, reports the time, and
 * removes the worktree.
 */
export async function runJob(
    job: RunnerJob,
    parent: JobContext
): Promise<JobResult> {
    const ctx: JobContext = { ...parent, log: runLog(parent.log, job) };
    const paths = runnerPaths(ctx.home);
    const worktreeId = job.resume?.worktreeId ?? job.runId;
    const dirs: RunDirs = {
        worktreeDir: path.join(paths.worktrees, worktreeId),
        runDir: path.join(paths.runs, job.runId),
        logsDir: paths.logs,
    };
    const startedAt = Date.now();
    const sessionLog = createSessionLog({ worktreeDir: dirs.worktreeDir });
    let repoDir: string | null = null;
    let outcome: SessionOutcome;

    try {
        if (!isSafeJob(job)) {
            throw new JobRejected(
                "O trabalho recebido tem campos fora do formato esperado."
            );
        }
        if (ctx.blockedReason !== undefined) {
            throw new StepFailed(ctx.blockedReason);
        }
        assertSandboxReady(sandboxOf(job), ctx);
        assertNotInterrupted(ctx);
        await sweepBeforeRun(job, ctx, paths, worktreeId);
        await ensurePrivateDir(paths.worktrees);
        await ensurePrivateDir(dirs.runDir);
        await writeRunnerPid(dirs.runDir);
        await writeRunFile(dirs.runDir, {
            cardId: job.cardId,
            stageKey: job.stageKey,
            command: job.command,
            slug: job.slug,
            kind: job.kind,
            runToken: job.runToken,
            runner: ctx.runner,
            ...(job.resume ? { worktreeId } : {}),
        });
        await ensurePrivateDir(paths.logs);
        repoDir = await openWorktree(job, ctx, dirs.worktreeDir);
        assertNotInterrupted(ctx);
        outcome = await runSession(job, ctx, dirs, { repoDir, sessionLog });
    } catch (error) {
        outcome = outcomeOfFailure(error, ctx, ctx.signal.aborted);
    }

    if (runnerClosesStage(outcome.exit)) {
        await ctx.api
            .tool(job.runToken, "complete_stage", {
                cardId: job.cardId,
                stage: job.stageKey,
                outcome: "failed",
                runnerExit: outcome.exit,
                ...(outcome.usageResetAt === null
                    ? {}
                    : { usageResetAt: outcome.usageResetAt }),
                summary: failureSummary(job, ctx.runner, outcome.exit, {
                    detail:
                        outcome.detail === null
                            ? null
                            : redactHome(outcome.detail),
                    denials: sessionLog.denialCount(),
                }),
            })
            .catch(tellBoard(ctx));
    }
    const durationMs = Date.now() - startedAt;
    const tail = sessionLog.tail();
    const keptRepoDir = keptRepoDirOf(job, outcome, repoDir);
    await ctx.api
        .finish(job.runId, {
            turns: outcome.turns,
            durationMs,
            exit: outcome.exit,
            ...(outcome.sessionId === null
                ? {}
                : { sessionId: outcome.sessionId }),
            ...(outcome.sandboxed === null
                ? {}
                : { sandboxed: outcome.sandboxed }),
            ...(sessionLog.denialCount() === 0
                ? {}
                : { permissionDenials: sessionLog.denialCount() }),
            ...(tail === null ? {} : { session: tail }),
            ...(keptRepoDir === null ? {} : { worktreeKept: true }),
        })
        .catch(tellBoard(ctx));

    await rm(dirs.runDir, { recursive: true, force: true });
    await settleWorktree({
        keptRepoDir,
        repoDir,
        keepAll: ctx.keepWorktrees,
        keptDir: paths.kept,
        worktreeId,
        worktreeDir: dirs.worktreeDir,
    });
    ctx.log(
        `${jobLabel(job)}: ${outcome.exit} · ${outcome.turns} turnos · ${Math.round(durationMs / MS_PER_SECOND)} s`
    );
    return {
        exit: outcome.exit,
        turns: outcome.turns,
        durationMs,
        revoked: outcome.revoked,
    };
}
