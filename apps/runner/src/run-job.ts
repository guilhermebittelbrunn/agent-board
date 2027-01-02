import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { chmod, mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { createInterface } from "node:readline";
import type {
    CycleWorkResult,
    RunnerExit,
    RunnerJob,
    RunnerResumeFailure,
} from "@repo/kanban-contract";
import { createActivityLog } from "./activity.ts";
import {
    AgentConfigError,
    type BaseRefs,
    forgetStaleExcludes,
    permissionsAt,
    resolveBase,
    restoreAgentConfig,
    stageUncommittedConfig,
} from "./agent-config.ts";
import { ApiError, type RunnerApi } from "./api.ts";
import { ensurePrivateDir, runnerPaths } from "./config.ts";
import {
    cycleWorkError,
    type MechanicalCycleWork,
    runCycleWork,
} from "./cycle-work.ts";
import {
    fetchOrigin,
    removeWorktreePlan,
    repositoryUrl,
    runGit,
    runGitSteps,
    worktreePlan,
} from "./git.ts";
import { isSafeJob, workBaseOf } from "./job.ts";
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
import { createLiveInbox, type LiveInbox } from "./live-messages.ts";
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
    isAutomaticResume,
    keepsSession,
    restartNote,
    sessionNeverOpened,
    setAsideWorktree,
} from "./resume.ts";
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
    baseConfigPrompt,
    buildAgentArgs,
    buildAgentEnv,
    buildPrompt,
    deniedTools,
    mcpConfig,
    nodeHookCommand,
    protectedBranchHookConfig,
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
    DEFAULT_HEARTBEAT_MS,
    type HeartbeatAnswer,
    type SupervisorResult,
    superviseAgent,
} from "./supervisor.ts";
import {
    findUnpushedWork,
    type UnpushedWork,
    type UnpushedWorkScope,
} from "./unpushed-work.ts";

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
const GATE_HOOK_MARGIN_SECONDS = 180;
const PRIVATE_EXECUTABLE_MODE = 0o700;
const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const PROGRESS_EVERY_MS = 60_000;
const LINE_BREAK = /\r?\n/;

class StepFailed extends Error {}

class WorktreeGone extends StepFailed {}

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
            cycle: "ciclo",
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

async function fetchBase(repoDir: string): Promise<void> {
    const fetched = await fetchOrigin(repoDir);
    if (fetched.code !== 0) {
        throw new StepFailed(
            `git fetch: ${fetched.stderr.trim().split("\n").at(-1) ?? ""}`
        );
    }
}

/** One runner at a time in the shared clone; whatever goes wrong fails the stage with its reason. */
async function inClone<T>(repoDir: string, work: () => Promise<T>): Promise<T> {
    try {
        return await withRepoLock(`${repoDir}.lock`, work);
    } catch (error) {
        throw error instanceof StepFailed
            ? error
            : new StepFailed((error as Error).message);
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
        await fetchBase(repoDir);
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
            baseBranch: workBaseOf(job),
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

/**
 * A continuation reuses the folder the previous run kept; it must still be there and on the card's
 * branch. It fetches too: the permissions come from `origin/<base>`, a ref the previous session
 * could write in the clone.
 */
async function resumeWorktree(
    job: RunnerJob,
    ctx: JobContext,
    worktreeDir: string
): Promise<string> {
    const repoDir = repoDirOf(job, ctx);
    if (!(existsSync(worktreeDir) && existsSync(path.join(repoDir, ".git")))) {
        throw new WorktreeGone(WORKTREE_GONE);
    }
    const head = await runGit({
        args: ["rev-parse", "--abbrev-ref", "HEAD"],
        cwd: worktreeDir,
    });
    if (head.code !== 0 || head.stdout.trim() !== job.branch) {
        throw new WorktreeGone(WORKTREE_GONE);
    }
    await inClone(repoDir, () => fetchBase(repoDir));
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
    await inClone(repoDir, () => addWorktree(job, ctx, worktreeDir, repoDir));
    return repoDir;
}

type SessionOutcome = {
    exit: RunnerExit;
    turns: number;
    sessionId: string | null;
    detail: string | null;
    revoked: boolean;
    neverOpened?: boolean;
    usageResetAt: string | null;
    cliError: string | null;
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

const CONTROL_CHARS = /\p{Cc}/gu;
const SHORT_SHA_LENGTH = 7;

const asStepFailure = (error: unknown) =>
    error instanceof AgentConfigError ? new StepFailed(error.message) : error;

/** Swaps the branch's agent config for the base's before the session loads it. */
async function agentConfigOf(
    job: RunnerJob,
    ctx: Pick<JobContext, "log">,
    worktreeDir: string
): Promise<{ refs: BaseRefs; restored: boolean }> {
    const base = job.repository.baseBranch;
    try {
        const refs = await resolveBase(worktreeDir, base);
        await forgetStaleExcludes(worktreeDir, refs.tip);
        if (job.resume) {
            await stageUncommittedConfig(worktreeDir);
        }
        // A setup branch is written by the board and may be the only place with a `.claude/`.
        const files =
            job.kind === "setup"
                ? null
                : await restoreAgentConfig(worktreeDir, refs.mergeBase);
        if (files) {
            const names = files.join(", ").replace(CONTROL_CHARS, "?");
            ctx.log(
                `a branch ${job.branch} mudou a configuração do agente; a sessão usa a versão de ${base} (${refs.mergeBase.slice(0, SHORT_SHA_LENGTH)}): ${names}`
            );
        }
        return { refs, restored: files !== null };
    } catch (error) {
        throw asStepFailure(error);
    }
}

/**
 * `allow` comes from the base, so a branch cannot widen what its own next stage may run; `deny`
 * adds up both sides, so a branch cannot drop a prohibition either.
 */
export async function resolvePermissions(
    ctx: Pick<JobContext, "permissions" | "log">,
    job: Pick<RunnerJob, "kind" | "branch" | "repository">,
    worktreeDir: string,
    { tip, mergeBase }: BaseRefs
): Promise<AgentPermissions> {
    const [base, branch] = await Promise.all([
        permissionsAt(worktreeDir, tip),
        permissionsAt(worktreeDir, "HEAD"),
    ]);
    const deny = [...new Set([...base.deny, ...branch.deny])];
    ctx.log(describeRepoDeny(deny));
    if (ctx.permissions.mode === "skip") {
        return { mode: "skip", deny };
    }
    const fromBranch = job.kind === "setup";
    const allow = fromBranch ? branch.allow : base.allow;
    if (!fromBranch) {
        // A rule the base removed after the branch was cut is not one the branch is adding.
        const old = await permissionsAt(worktreeDir, mergeBase);
        const waiting = branch.allow.filter(
            (rule) => !(base.allow.includes(rule) || old.allow.includes(rule))
        );
        if (waiting.length > 0) {
            ctx.log(
                `regras de allow que só a branch ${job.branch} tem não valem até o merge em ${job.repository.baseBranch}: ${waiting.join(", ").replace(CONTROL_CHARS, "?")}`
            );
        }
    }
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

/** Only a card's run has a branch whose work the next stage reads from the remote. */
function unpushedWorkScope(
    job: RunnerJob,
    dirs: RunDirs,
    repoDir: string
): UnpushedWorkScope | null {
    return job.kind === "card"
        ? {
              worktreeDir: dirs.worktreeDir,
              gitCommonDir: path.join(repoDir, ".git"),
              branch: job.branch,
              baseBranch: workBaseOf(job),
              inCycle: Boolean(job.cycleId),
              stateFile: path.join(dirs.runDir, "unpushed-work.json"),
          }
        : null;
}

/** Measured before the runner closes the stage, while the worktree still stands. */
async function unpushedWorkAtClose(
    job: RunnerJob,
    dirs: RunDirs,
    repoDir: string | null
): Promise<{ unpushedWork?: UnpushedWork }> {
    const scope =
        repoDir === null ? null : unpushedWorkScope(job, dirs, repoDir);
    const work = scope && (await findUnpushedWork(scope, runQuietly));
    return work ? { unpushedWork: work } : {};
}

/** The protected branch hook's config and the `--settings` file that runs it, both beside `mcp.json`. */
async function writeSessionSettings(
    job: RunnerJob,
    ctx: JobContext,
    dirs: RunDirs,
    {
        sandbox,
        secretScan,
        unpushedWork,
    }: {
        sandbox: object | null;
        secretScan: ScanScope | null;
        unpushedWork: UnpushedWorkScope | null;
    }
): Promise<string> {
    const configFile = path.join(dirs.runDir, "protected-branch.json");
    await writeFile(
        configFile,
        JSON.stringify(
            protectedBranchHookConfig(job, ctx.apiUrl, secretScan, unpushedWork)
        ),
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
                      path.join(dirs.runDir, GATE_CONFIG_FILE),
                      ...(unpushedWork === null ? [] : [configFile])
                  ),
                  timeoutSeconds:
                      job.verify.timeoutMinutes * SECONDS_PER_MINUTE +
                      GATE_HOOK_MARGIN_SECONDS,
              }
            : null;
    await writeFile(
        settingsFile,
        JSON.stringify(
            sessionSettings(command, sandbox, unpushedWork !== null, gate)
        ),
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
    {
        repoDir,
        sessionLog,
        inbox,
    }: { repoDir: string; sessionLog: SessionLog; inbox: LiveInbox }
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

    const agentConfig = await agentConfigOf(job, ctx, dirs.worktreeDir);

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
        unpushedWork: unpushedWorkScope(job, dirs, repoDir),
    });
    if (job.kind === "card") {
        await logStageCommand(job, ctx, dirs.worktreeDir);
    }
    const permissions = await resolvePermissions(
        ctx,
        job,
        dirs.worktreeDir,
        agentConfig.refs
    ).catch((error) => {
        throw asStepFailure(error);
    });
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
                ...(agentConfig.restored
                    ? {
                          configNote: baseConfigPrompt(
                              job.repository.baseBranch
                          ),
                      }
                    : {}),
            }),
        ],
        prompt: buildPrompt(job),
        inbox,
        onDelivered: (message) => {
            sessionLog.addMessage(message);
            ctx.log(`comentário de ${message.author.login} entrou na sessão`);
        },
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
                const delivered = inbox.delivered();
                const answer = await ctx.api.heartbeat(job.runId, {
                    turns: current,
                    session: batch,
                    permissionDenials: sessionLog.denialCount(),
                    delivered,
                });
                inbox.ack(delivered);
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
            `custo informado pela sessão${costScope(job)}: US$ ${result.costUsd.toFixed(COST_DECIMALS)}`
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
        cliError: result.cliError,
        sandboxed: sandbox.enabled,
        neverOpened: sessionNeverOpened(result),
    };
}

/** A resumed session reports the cost of the whole conversation, earlier runs included. */
const costScope = (job: RunnerJob): string =>
    job.resume ? " (soma da conversa retomada)" : "";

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

/** What the CLI said about its own end, sent only when it said it. */
function reportedByCli({ usageResetAt, cliError }: SessionOutcome) {
    return {
        ...(usageResetAt === null ? {} : { usageResetAt }),
        ...(cliError === null ? {} : { cliError }),
    };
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
        cliError: null,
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

/** What the run is working with; a restart replaces the folder, the log and the job. */
type RunState = {
    dirs: RunDirs;
    sessionLog: SessionLog;
    inbox: LiveInbox;
    repoDir: string | null;
    /** The job without its `resume` once the run started over. */
    current: RunnerJob;
    resumeFailed: RunnerResumeFailure | null;
};

type RunSetup = {
    paths: ReturnType<typeof runnerPaths>;
    runFile: Parameters<typeof writeRunFile>[1];
};

async function startOver(
    job: RunnerJob,
    ctx: JobContext,
    state: RunState,
    { paths, runFile, why }: RunSetup & { why: RunnerResumeFailure }
): Promise<string> {
    assertNotInterrupted(ctx);
    state.resumeFailed = why;
    await setAsideWorktree({
        keptDir: paths.kept,
        worktreeId: job.resume?.worktreeId ?? job.runId,
        worktreeDir: state.dirs.worktreeDir,
        repoDir: repoDirOf(job, ctx),
        log: ctx.log,
    });
    state.current = { ...job, resume: null };
    const worktreeDir = path.join(paths.worktrees, job.runId);
    state.dirs = { ...state.dirs, worktreeDir };
    state.sessionLog = createSessionLog({ worktreeDir });
    state.inbox = createLiveInbox();
    await writeRunFile(state.dirs.runDir, runFile);
    await ctx.api
        .tool(job.runToken, "post_update", {
            cardId: job.cardId,
            stage: job.stageKey,
            markdown: restartNote(why),
        })
        .catch(tellBoard(ctx));
    return openWorktree(state.current, ctx, worktreeDir);
}

/** Opens the worktree and runs the session; an automatic resume that cannot go on starts over once. */
async function runInWorktree(
    job: RunnerJob,
    ctx: JobContext,
    state: RunState,
    setup: RunSetup
): Promise<SessionOutcome> {
    let repoDir: string;
    try {
        repoDir = await openWorktree(job, ctx, state.dirs.worktreeDir);
    } catch (error) {
        if (!(isAutomaticResume(job) && error instanceof WorktreeGone)) {
            throw error;
        }
        repoDir = await startOver(job, ctx, state, {
            ...setup,
            why: "worktree_gone",
        });
    }
    state.repoDir = repoDir;
    assertNotInterrupted(ctx);
    const open = () =>
        runSession(state.current, ctx, state.dirs, {
            repoDir,
            sessionLog: state.sessionLog,
            inbox: state.inbox,
        });
    const outcome = await open();
    const retryFresh =
        isAutomaticResume(job) &&
        state.resumeFailed === null &&
        outcome.neverOpened;
    if (!retryFresh) {
        return outcome;
    }
    repoDir = await startOver(job, ctx, state, {
        ...setup,
        why: "session_unavailable",
    });
    state.repoDir = repoDir;
    return open();
}

/** A resumed session cut before its first line still has the id it was opened with. */
function sessionIdToReport(
    current: RunnerJob,
    outcome: SessionOutcome
): string | null {
    const resumed = current.resume?.sessionId ?? null;
    return (
        outcome.sessionId ??
        (keepsSession(current, outcome.exit, resumed) ? resumed : null)
    );
}

const keptRepoDirOf = (
    job: RunnerJob,
    exit: RunnerExit,
    sessionId: string | null,
    repoDir: string | null
): string | null => (keepsSession(job, exit, sessionId) ? repoDir : null);

const sessionFields = (
    sessionId: string | null,
    resumeFailed: RunnerResumeFailure | null
) => ({
    ...(sessionId === null ? {} : { sessionId }),
    ...(resumeFailed === null ? {} : { resumeFailed }),
});

function finishReport(
    outcome: SessionOutcome,
    {
        state,
        sessionId,
        durationMs,
        worktreeKept,
    }: {
        state: RunState;
        sessionId: string | null;
        durationMs: number;
        worktreeKept: boolean;
    }
): Parameters<JobContext["api"]["finish"]>[1] {
    const { sessionLog, inbox, resumeFailed } = state;
    const denials = sessionLog.denialCount();
    const tail = sessionLog.tail();
    const delivered = inbox.delivered();
    return {
        turns: outcome.turns,
        durationMs,
        exit: outcome.exit,
        ...sessionFields(sessionId, resumeFailed),
        ...(outcome.sandboxed === null ? {} : { sandboxed: outcome.sandboxed }),
        ...(denials === 0 ? {} : { permissionDenials: denials }),
        ...(tail === null ? {} : { session: tail }),
        ...(delivered.length === 0 ? {} : { delivered }),
        ...(worktreeKept ? { worktreeKept: true } : {}),
    };
}

/** Keeps the run alive while git and the check run, and stops them when the board ends it. */
function beatWhileWorking(
    job: RunnerJob,
    ctx: JobContext,
    ended: AbortController
): () => void {
    const timer = setInterval(() => {
        ctx.api
            .heartbeat(job.runId, { turns: 0 })
            .then((answer) => {
                if (!answer.active) {
                    ended.abort();
                }
            })
            .catch(tellBoard(ctx));
    }, ctx.heartbeatIntervalMs ?? DEFAULT_HEARTBEAT_MS);
    return () => clearInterval(timer);
}

/** A run of the cycle itself with no session: git, the check and the report. */
async function runMechanicalJob(
    job: RunnerJob,
    work: MechanicalCycleWork,
    ctx: JobContext
): Promise<JobResult> {
    const paths = runnerPaths(ctx.home);
    const worktreeDir = path.join(paths.worktrees, job.runId);
    const runDir = path.join(paths.runs, job.runId);
    const startedAt = Date.now();
    const ended = new AbortController();
    const stopBeating = beatWhileWorking(job, ctx, ended);
    let repoDir: string | null = null;
    let result: CycleWorkResult;
    try {
        if (ctx.blockedReason !== undefined) {
            throw new StepFailed(ctx.blockedReason);
        }
        assertNotInterrupted(ctx);
        await sweepBeforeRun(job, ctx, paths, job.runId);
        await ensurePrivateDir(paths.worktrees);
        await ensurePrivateDir(runDir);
        await writeRunnerPid(runDir);
        repoDir = await prepareWorktree(job, ctx, worktreeDir);
        result = await runCycleWork({
            work,
            worktreeDir,
            install: job.install,
            verify: job.verify ?? null,
            env: verifyEnv(process.env),
            deadlineAt: new Date(job.deadlineAt),
            signal: AbortSignal.any([ctx.signal, ended.signal]),
            log: ctx.log,
            killGraceMs: ctx.killGraceMs,
            onSpawn: (pid) => {
                writeVerifyPid(runDir, pid).catch(() => null);
            },
        });
    } catch (error) {
        result = cycleWorkError(redactHome((error as Error).message));
    } finally {
        stopBeating();
    }
    const durationMs = Date.now() - startedAt;
    const exit: RunnerExit = result.status === "error" ? "error" : "exited";
    await ctx.api.reportCycleWork(job.runId, result).catch(tellBoard(ctx));
    await ctx.api
        .finish(job.runId, { turns: 0, durationMs, exit })
        .catch(tellBoard(ctx));
    await rm(runDir, { recursive: true, force: true });
    if (repoDir !== null && !ctx.keepWorktrees) {
        await removeWorktree(repoDir, worktreeDir);
    }
    ctx.log(`ciclo, ${work.op}: ${result.status}`);
    return { exit, turns: 0, durationMs, revoked: ended.signal.aborted };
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
    const work = job.cycleWork;
    if (work && work.op !== "session" && isSafeJob(job)) {
        return runMechanicalJob(job, work as MechanicalCycleWork, ctx);
    }
    const paths = runnerPaths(ctx.home);
    const worktreeId = job.resume?.worktreeId ?? job.runId;
    const dirs: RunDirs = {
        worktreeDir: path.join(paths.worktrees, worktreeId),
        runDir: path.join(paths.runs, job.runId),
        logsDir: paths.logs,
    };
    const startedAt = Date.now();
    let outcome: SessionOutcome;
    const runFile = {
        cardId: job.cardId,
        stageKey: job.stageKey,
        command: job.command,
        slug: job.slug,
        kind: job.kind,
        runToken: job.runToken,
        runner: ctx.runner,
    };
    const state: RunState = {
        dirs,
        sessionLog: createSessionLog({ worktreeDir: dirs.worktreeDir }),
        inbox: createLiveInbox(),
        repoDir: null,
        current: job,
        resumeFailed: null,
    };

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
            ...runFile,
            ...(job.resume ? { worktreeId } : {}),
        });
        await ensurePrivateDir(paths.logs);
        outcome = await runInWorktree(job, ctx, state, { paths, runFile });
    } catch (error) {
        outcome = outcomeOfFailure(error, ctx, ctx.signal.aborted);
    }

    const { sessionLog, repoDir, current } = state;
    const { worktreeDir } = state.dirs;
    if (runnerClosesStage(outcome.exit)) {
        await ctx.api
            .tool(job.runToken, "complete_stage", {
                cardId: job.cardId,
                stage: job.stageKey,
                outcome: "failed",
                runnerExit: outcome.exit,
                ...reportedByCli(outcome),
                ...(await unpushedWorkAtClose(current, state.dirs, repoDir)),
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
    const sessionId = sessionIdToReport(current, outcome);
    const keptRepoDir = keptRepoDirOf(job, outcome.exit, sessionId, repoDir);
    await ctx.api
        .finish(
            job.runId,
            finishReport(outcome, {
                state,
                sessionId,
                durationMs,
                worktreeKept: keptRepoDir !== null,
            })
        )
        .catch(tellBoard(ctx));

    await rm(dirs.runDir, { recursive: true, force: true });
    await settleWorktree({
        keptRepoDir,
        repoDir,
        keepAll: ctx.keepWorktrees,
        keptDir: paths.kept,
        worktreeId: path.basename(worktreeDir),
        worktreeDir,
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
