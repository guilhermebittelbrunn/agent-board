import { execFile } from "node:child_process";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { chmod, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { createRunnerApi, registerRunner } from "./api.ts";
import {
    defaultHome,
    defaultRunnerName,
    type RunnerConfig,
    runnerPaths,
    shortRunnerId,
    tokenEnding,
} from "./config.ts";
import {
    listCredentials,
    nextRunnerName,
    pickCredential,
    removeCredential,
    saveCredential,
} from "./credentials.ts";
import {
    BLOCKED_NOTICE,
    blocksWork,
    checkHealth,
    createHealthMonitor,
    describeHealth,
} from "./health.ts";
import { isWsl, NATIVE_WINDOWS_REFUSAL } from "./hostPlatform.ts";
import { createInterruptHandler } from "./interrupt.ts";
import { sweepKeptWorktrees, sweepLeftoverRuns } from "./leftovers.ts";
import { acquireRunnerLock, runnerHolder } from "./lock.ts";
import { checkGitCredential, machineNotices } from "./machineNotices.ts";
import {
    BYTES_PER_GIB,
    DEFAULT_SLOTS,
    IDLE_AFTER_MS,
    IDLE_POLL_MS,
    MAX_SLOTS,
    MIN_FREE_DISK_GIB,
    POLL_MS,
    pollForWork,
} from "./poll.ts";
import type { AgentCommand } from "./run-job.ts";
import { removeWorktree, reportLeftovers } from "./run-job.ts";
import { findOnPath } from "./sandbox.ts";
import {
    type ExecResult,
    installService,
    pickServiceCredential,
    SERVICE_RUNNER_ID,
    type ServiceDeps,
    type ServicePick,
    type ServicePlatform,
    type ServiceReport,
    type ServiceTarget,
    serviceFile,
    servicePlatform,
    serviceStatus,
    uninstallService,
} from "./service.ts";
import type { AgentPermissions } from "./session.ts";
import { killAgentsNow } from "./supervisor.ts";

export type StartOptions = {
    command: "start";
    home: string;
    /** Id, id prefix or name of the runner to start; the oldest free one when absent. */
    runner: string | null;
    /** Only runners registered against this API; one machine may serve production and a local board. */
    apiUrl: string | null;
    pollIntervalMs: number;
    /** Below this much free space, the runner claims nothing; `0` turns the check off. */
    minFreeDiskBytes: number;
    repoBase: string;
    keepWorktrees: boolean;
    agent: AgentCommand;
    /** False under `--agent-command`, where a stub stands in for Claude and there is no login to check. */
    agentIsClaude: boolean;
    permissions: AgentPermissions;
    /** How many stages this process runs at once. */
    slots: number;
};

export type RegisterOptions = {
    command: "register";
    home: string;
    code: string;
    /** When absent, the API of the last runner registered here, or the local one. */
    apiUrl: string | null;
    name: string | null;
};

export type ListOptions = { command: "list"; home: string };

export type DoctorOptions = { command: "doctor" };

export const SERVICE_ACTIONS = ["install", "uninstall", "status"] as const;

export type ServiceOptions = {
    command: "service";
    action: (typeof SERVICE_ACTIONS)[number];
    home: string;
    /** Id, id prefix or name; required for install and uninstall when the machine has several runners. */
    runner: string | null;
    /** Only `install` writes it into the service. */
    slots: number;
};

export type ParsedArgs =
    | StartOptions
    | RegisterOptions
    | ListOptions
    | DoctorOptions
    | ServiceOptions
    | { command: "version" }
    | { command: "error"; message: string };

const MS_PER_SECOND = 1000;
const EXIT_USAGE = 2;
/** The shell convention for a process ended by Ctrl+C: 128 + SIGINT. */
const EXIT_INTERRUPTED = 130;
const WHITESPACE = /\s+/;
const TRAILING_SLASH = /\/+$/;
const DEFAULT_API_URL = "http://localhost:3002";
const SECONDS_PER_MINUTE = 60;
const DEFAULT_POLL_SECONDS = POLL_MS / MS_PER_SECOND;
const DEFAULT_REPO_BASE = "https://github.com";
const SKIP_PERMISSIONS_FLAG = "--dangerously-skip-permissions";

const slotsError = `--slots precisa ser um número inteiro de 1 a ${MAX_SLOTS}`;

function parseSlots(flags: Flags): number | null {
    const raw = flags.text("--slots");
    if (raw === undefined) {
        return DEFAULT_SLOTS;
    }
    const slots = Number(raw);
    return Number.isInteger(slots) && slots >= 1 && slots <= MAX_SLOTS
        ? slots
        : null;
}

export const USAGE = [
    "uso:",
    "  agent-board-runner register <código> [--api <url>] [--name <nome>] [--home <dir>]",
    "  agent-board-runner start [--runner <id|nome>] [--api <url>] [--home <dir>] [--poll-interval <s>]",
    `                           [--min-free-disk <GiB>] [--repo-base <url>] [--keep-worktrees] [${SKIP_PERMISSIONS_FLAG}]`,
    "                           [--agent-command <cmd>]",
    "  agent-board-runner list [--home <dir>]",
    `  agent-board-runner service install|uninstall|status [--runner <id|nome>] [--home <dir>] [--slots <1-${MAX_SLOTS}>]`,
    "  agent-board-runner doctor",
    "  agent-board-runner version",
    "",
    "Cada register adiciona um runner nesta máquina. Para rodar etapas ao mesmo tempo, use start --slots <n> ou inicie runners separados, cada um num terminal novo.",
    "service install deixa um runner rodando como serviço do sistema (launchd no macOS, systemd no Linux).",
    "doctor confere Claude Code, login, git, gh, Node, credencial do GitHub, sandbox e systemd nesta máquina.",
].join("\n");

const error = (message: string): ParsedArgs => ({ command: "error", message });

/** Paths typed by the person are relative to where they ran pnpm, not to this package. */
function resolveFrom(base: string, value: string): string {
    const candidate = path.resolve(base, value);
    return existsSync(candidate) ? candidate : value;
}

type Flags = {
    has(name: string): boolean;
    hasPrefix(prefix: string): boolean;
    text(name: string): string | undefined;
};

const BOOLEAN_FLAGS = new Set(["--keep-worktrees", SKIP_PERMISSIONS_FLAG]);

function readFlags(args: string[]): { flags: Flags; positional: string[] } {
    const values = new Map<string, string | true>();
    const positional: string[] = [];
    for (let index = 0; index < args.length; index += 1) {
        const arg = args[index];
        const next = args[index + 1];
        if (!arg.startsWith("--")) {
            positional.push(arg);
        } else if (
            BOOLEAN_FLAGS.has(arg) ||
            next === undefined ||
            next.startsWith("--")
        ) {
            values.set(arg, true);
        } else {
            values.set(arg, next);
            index += 1;
        }
    }
    return {
        positional,
        flags: {
            has: (name) => values.has(name),
            hasPrefix: (prefix) =>
                [...values.keys()].some((key) => key.startsWith(prefix)),
            text: (name) => {
                const value = values.get(name);
                return typeof value === "string" ? value : undefined;
            },
        },
    };
}

function parseStart(flags: Flags, home: string, cwd: string): ParsedArgs {
    if (flags.hasPrefix("--permission-mode")) {
        return error(
            `--permission-mode não existe; o padrão é acceptEdits com a lista allow do repositório, e ${SKIP_PERMISSIONS_FLAG} desliga as checagens`
        );
    }
    const seconds = Number(
        flags.text("--poll-interval") ?? DEFAULT_POLL_SECONDS
    );
    if (!(Number.isFinite(seconds) && seconds >= 1)) {
        return error("--poll-interval precisa ser um número de segundos >= 1");
    }
    const minFreeGib = Number(
        flags.text("--min-free-disk") ?? MIN_FREE_DISK_GIB
    );
    if (!(Number.isFinite(minFreeGib) && minFreeGib >= 0)) {
        return error("--min-free-disk precisa ser um número de GiB >= 0");
    }
    const slots = parseSlots(flags);
    if (slots === null) {
        return error(slotsError);
    }
    const repoBase = flags.text("--repo-base") ?? DEFAULT_REPO_BASE;
    const agentCommand = flags.text("--agent-command");
    if (agentCommand !== undefined && !repoBase.startsWith("file://")) {
        return error("--agent-command só é aceito com --repo-base file://…");
    }
    const [agentBin, ...agentArgs] = (agentCommand ?? "claude")
        .split(WHITESPACE)
        .filter((part) => part !== "")
        .map((part) => resolveFrom(cwd, part));
    return {
        command: "start",
        home,
        runner: flags.text("--runner") ?? null,
        apiUrl: flags.text("--api") ?? null,
        pollIntervalMs: seconds * MS_PER_SECOND,
        minFreeDiskBytes: minFreeGib * BYTES_PER_GIB,
        repoBase,
        keepWorktrees: flags.has("--keep-worktrees"),
        agent: { command: agentBin, args: agentArgs },
        agentIsClaude: agentCommand === undefined,
        permissions: flags.has(SKIP_PERMISSIONS_FLAG)
            ? { mode: "skip" }
            : { mode: "acceptEdits", allow: [] },
        slots,
    };
}

function parseService(
    flags: Flags,
    actionName: string | undefined,
    home: string
): ParsedArgs {
    const action = SERVICE_ACTIONS.find((known) => known === actionName);
    if (action === undefined) {
        return error(
            "use service install, service uninstall ou service status"
        );
    }
    const slots = parseSlots(flags);
    if (slots === null) {
        return error(slotsError);
    }
    return {
        command: "service",
        action,
        home,
        runner: flags.text("--runner") ?? null,
        slots,
    };
}

export function parseArgs(
    argv: string[],
    env: NodeJS.ProcessEnv = process.env,
    cwd = env.INIT_CWD ?? process.cwd()
): ParsedArgs {
    const [command, ...rest] = argv;
    const { flags, positional } = readFlags(rest);
    const home = path.resolve(cwd, flags.text("--home") ?? defaultHome(env));

    if (command === "start") {
        return parseStart(flags, home, cwd);
    }
    if (command === "list") {
        return { command: "list", home };
    }
    if (command === "doctor") {
        return { command: "doctor" };
    }
    if (command === "service") {
        return parseService(flags, positional[0], home);
    }
    if (command === "version" || command === "--version") {
        return { command: "version" };
    }
    if (command !== "register") {
        return error(USAGE);
    }
    const [code] = positional;
    if (code === undefined) {
        return error("informe o código gerado no board");
    }
    return {
        command: "register",
        home,
        code,
        apiUrl: flags.text("--api") ?? null,
        name: flags.text("--name") ?? null,
    };
}

const pad = (value: number) => String(value).padStart(2, "0");

function clock(date = new Date()): string {
    return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/** Every line carries the runner's short id, so two terminals on one machine read apart. */
export function createSay(runnerId: string | null) {
    const tag =
        runnerId === null ? "runner" : `runner ${shortRunnerId(runnerId)}`;
    return (line: string) =>
        process.stdout.write(`[${tag} ${clock()}] ${line}\n`);
}

const say = createSay(null);

const versionFile = () => path.join(import.meta.dirname, "..", "VERSION");

/** Written by install-bin next to the installed copy; a run from the checkout has none. */
export function runnerVersion(): string {
    try {
        return readFileSync(versionFile(), "utf8").trim();
    } catch {
        return "rodando do checkout (pnpm --filter runner cli)";
    }
}

const describeRunner = (credential: RunnerConfig) =>
    `${credential.name} (id ${shortRunnerId(credential.runnerId)} · token terminando em ${tokenEnding(credential.token)})`;

async function register(options: RegisterOptions): Promise<number> {
    const existing = await listCredentials(options.home);
    const apiUrl = options.apiUrl ?? existing.at(-1)?.apiUrl ?? DEFAULT_API_URL;
    const name = options.name ?? nextRunnerName(defaultRunnerName(), existing);
    try {
        const result = await registerRunner(apiUrl, options.code, name);
        const credential: RunnerConfig = {
            apiUrl,
            runnerId: result.runnerId,
            name: result.name,
            token: result.token,
            registeredAt: new Date().toISOString(),
        };
        const file = await saveCredential(options.home, credential);
        say(
            `registrado ${describeRunner(credential)} em ${apiUrl}; credencial em ${file} (modo 0600)`
        );
        const total = existing.length + 1;
        say(
            total === 1
                ? 'rode "agent-board-runner start" para ele buscar trabalho'
                : `${total} runners nesta máquina; cada "agent-board-runner start", num terminal, roda o próximo livre`
        );
        return 0;
    } catch (failure) {
        say(`registro recusado: ${(failure as Error).message}`);
        return 1;
    }
}

async function list(options: ListOptions): Promise<number> {
    const credentials = await listCredentials(options.home);
    if (credentials.length === 0) {
        say(`nenhum runner registrado em ${options.home}`);
        return 0;
    }
    for (const credential of credentials) {
        const pid = runnerHolder(options.home, credential.runnerId);
        say(
            `${describeRunner(credential)} · ${credential.apiUrl} · ${pid === null ? "parado" : `rodando (pid ${pid})`}`
        );
    }
    return 0;
}

const PICK_REFUSAL = {
    none: 'nenhum runner registrado; gere um código no board e rode "agent-board-runner register <código>"',
    all_busy:
        'todos os runners desta máquina já estão rodando; para mais um, gere um código no board e rode "agent-board-runner register <código>"',
    not_found: "nenhum runner registrado com esse id ou nome",
    ambiguous: "mais de um runner começa com esse id; use mais caracteres",
} as const;

async function start(options: StartOptions): Promise<number> {
    const credentials = (await listCredentials(options.home)).filter(
        (credential) =>
            options.apiUrl === null ||
            credential.apiUrl.replace(TRAILING_SLASH, "") ===
                options.apiUrl.replace(TRAILING_SLASH, "")
    );
    const pick = pickCredential(
        credentials,
        (runnerId) => runnerHolder(options.home, runnerId) !== null,
        options.runner
    );
    if (!pick.ok) {
        say(
            pick.reason === "none" && options.apiUrl !== null
                ? `nenhum runner registrado para ${options.apiUrl}; registre um com "agent-board-runner register <código> --api ${options.apiUrl}"`
                : PICK_REFUSAL[pick.reason]
        );
        return 1;
    }
    const config = pick.credential;
    const lock = await acquireRunnerLock(options.home, config.runnerId);
    if (!lock.ok) {
        say(
            `${describeRunner(config)} já está rodando em outro terminal (pid ${lock.pid})`
        );
        return 1;
    }
    const log = createSay(config.runnerId);
    const runner = { name: config.name, id: config.runnerId };
    const monitor = createHealthMonitor({
        check: () =>
            checkHealth(
                healthDeps(),
                options.agentIsClaude ? options.agent.command : null
            ),
        now: Date.now,
        log,
    });
    const api = createRunnerApi(config.apiUrl, config.token, fetch, {
        version: runnerVersion(),
        health: monitor.current,
        slots: options.slots,
    });
    if (options.permissions.mode === "skip") {
        process.stderr.write(
            [
                "",
                `ATENÇÃO: ${SKIP_PERMISSIONS_FLAG} ligado.`,
                "As sessões do Claude vão rodar qualquer comando sem pedir permissão nesta máquina.",
                "Só os hooks, as regras deny do repositório e as regras do GitHub ficam como rede de proteção.",
                "",
            ].join("\n")
        );
    }
    log(`${describeRunner(config)} · pasta ${options.home}`);
    log(`versão ${runnerVersion()}`);
    await monitor.refreshIfDue();
    await reportLeftovers(await sweepLeftoverRuns(runnerPaths(options.home)), {
        api,
        runner,
        log,
    });
    await sweepKeptWorktrees(
        runnerPaths(options.home),
        Date.now(),
        removeWorktree
    );
    const controller = new AbortController();
    const onInterrupt = createInterruptHandler({
        onFirst: () => {
            log(
                "encerrando; as etapas em andamento vão ser reportadas como interrompidas (Ctrl+C de novo sai na hora)"
            );
            controller.abort();
        },
        onForce: () => {
            killAgentsNow();
            process.exit(EXIT_INTERRUPTED);
        },
    });
    process.on("SIGINT", onInterrupt);
    // launchd and systemd stop a service with SIGTERM. Without this handler Node dies at once and
    // the agent, in its own process group, outlives the runner holding the run's token.
    process.on("SIGTERM", onInterrupt);
    log(
        `buscando trabalho em ${config.apiUrl} com ${options.slots} ${options.slots === 1 ? "vaga" : "vagas"} a cada ${options.pollIntervalMs / MS_PER_SECOND} s (${IDLE_POLL_MS / MS_PER_SECOND} s depois de ${IDLE_AFTER_MS / MS_PER_SECOND / SECONDS_PER_MINUTE} min sem trabalho)`
    );
    const end = await pollForWork({
        apiUrl: config.apiUrl,
        runner,
        home: options.home,
        repoBase: options.repoBase,
        agent: options.agent,
        permissions: options.permissions,
        keepWorktrees: options.keepWorktrees,
        api,
        health: monitor,
        log,
        pollIntervalMs: options.pollIntervalMs,
        slots: options.slots,
        minFreeDiskBytes: options.minFreeDiskBytes,
        signal: controller.signal,
    });
    if (end.reason === "refused" && end.code === "RUNNER_REVOKED") {
        await removeCredential(options.home, config.runnerId);
        log(
            "runner revogado no board; a credencial dele saiu desta máquina. Rode start de novo para usar outro runner registrado"
        );
        return 1;
    }
    if (end.reason === "refused") {
        log(
            `o board recusou o token do runner (${end.code}); confira se ${config.apiUrl} é a API certa ou registre de novo`
        );
        return 1;
    }
    return 0;
}

const SERVICE_PICK_REFUSAL: Record<
    Extract<ServicePick, { ok: false }>["reason"],
    string
> = {
    ...PICK_REFUSAL,
    needs_runner:
        'esta máquina tem mais de um runner; informe qual com --runner <id|nome> (veja "agent-board-runner list")',
};

const SERVICE_FILE_MODE = 0o644;

function execQuietly(
    file: string,
    args: string[],
    timeoutMs?: number
): Promise<ExecResult> {
    return new Promise((resolve) => {
        execFile(
            file,
            args,
            { encoding: "utf8", timeout: timeoutMs },
            (failure, stdout, stderr) => {
                const exitCode =
                    typeof failure?.code === "number" ? failure.code : 1;
                resolve({
                    code: failure === null ? 0 : exitCode,
                    stdout,
                    stderr: stderr || (failure?.message ?? ""),
                });
            }
        );
    });
}

const healthDeps = () => ({
    exec: execQuietly,
    nodeVersion: process.version,
    now: Date.now,
});

async function doctor(): Promise<number> {
    const health = await checkHealth(healthDeps(), "claude");
    const now = Date.now();
    for (const line of describeHealth(health, now)) {
        say(line);
    }
    const { exec, wsl, systemdBooted } = systemdDeps();
    for (const line of await machineNotices({
        exec,
        wsl,
        systemdBooted,
        platform: process.platform,
        find: (bin) => findOnPath(bin),
        gitCredential: () => checkGitCredential(),
    })) {
        say(line);
    }
    const blocked = blocksWork(health, now);
    if (blocked) {
        say(BLOCKED_NOTICE);
    }
    say(
        "o serviço usa o PATH gravado no service install; a Configuração do board, em Runners, mostra o que o runner em execução enxerga"
    );
    return blocked ? 1 : 0;
}

const systemdDeps = () => ({
    exec: execQuietly,
    wsl: isWsl(process.platform, os.release(), process.env),
    systemdBooted: existsSync("/run/systemd/system"),
});

function systemServiceDeps(home: string): ServiceDeps {
    return {
        ...systemdDeps(),
        readFile: (file) => readFile(file, "utf8").catch(() => null),
        writeFile: async (file, content) => {
            // launchd refuses an agent whose plist others can write; 0644 is what it expects.
            await writeFile(file, content, { mode: SERVICE_FILE_MODE });
            await chmod(file, SERVICE_FILE_MODE);
        },
        rm: (file) => rm(file, { force: true }),
        mkdir: async (dir, mode) => {
            await mkdir(dir, { recursive: true, mode });
        },
        exists: existsSync,
        holder: (runnerId) => runnerHolder(home, runnerId),
        sleep: (ms) => sleep(ms),
        uid: process.getuid?.() ?? 0,
        user: os.userInfo().username,
        homedir: os.homedir(),
        xdgConfigHome: process.env.XDG_CONFIG_HOME,
    };
}

const targetOf = (
    platform: ServicePlatform,
    home: string,
    credential: Pick<RunnerConfig, "runnerId" | "name">
): ServiceTarget => ({
    platform,
    home,
    runnerId: credential.runnerId,
    runnerName: credential.name,
});

const printReport = (report: ServiceReport): number => {
    for (const line of report.lines) {
        say(line);
    }
    return report.ok ? 0 : 1;
};

async function serviceStatusOfAll(
    platform: ServicePlatform,
    options: ServiceOptions,
    credentials: RunnerConfig[],
    deps: ServiceDeps
): Promise<number> {
    if (credentials.length === 0) {
        say(`nenhum runner registrado em ${options.home}`);
        return 0;
    }
    for (const credential of credentials) {
        printReport(
            await serviceStatus(
                targetOf(platform, options.home, credential),
                deps
            )
        );
    }
    return 0;
}

/**
 * A revoked runner loses its credential on its next start, but its service is still there,
 * restarting; the id the person reads in the service name is enough to remove it.
 */
function orphanTarget(
    platform: ServicePlatform,
    options: ServiceOptions,
    credentials: RunnerConfig[],
    deps: ServiceDeps
): ServiceTarget | null {
    const wanted = options.runner;
    if (
        options.action !== "uninstall" ||
        wanted === null ||
        !SERVICE_RUNNER_ID.test(wanted) ||
        credentials.some(
            (credential) =>
                shortRunnerId(credential.runnerId) === shortRunnerId(wanted)
        )
    ) {
        return null;
    }
    const target = targetOf(platform, options.home, {
        runnerId: wanted,
        name: wanted,
    });
    return deps.exists(serviceFile(target, deps)) ? target : null;
}

async function service(options: ServiceOptions): Promise<number> {
    const platform = servicePlatform(process.platform);
    if (platform === null) {
        say("service só existe no macOS e no Linux");
        return 1;
    }
    const deps = systemServiceDeps(options.home);
    const credentials = await listCredentials(options.home);
    if (options.action === "status" && options.runner === null) {
        return serviceStatusOfAll(platform, options, credentials, deps);
    }
    const pick = pickServiceCredential(credentials, options.runner);
    if (!pick.ok) {
        const orphan =
            pick.reason === "not_found" || pick.reason === "none"
                ? orphanTarget(platform, options, credentials, deps)
                : null;
        if (orphan !== null) {
            return printReport(await uninstallService(orphan, deps));
        }
        say(SERVICE_PICK_REFUSAL[pick.reason]);
        return 1;
    }
    const target = targetOf(platform, options.home, pick.credential);
    if (options.action === "status") {
        return printReport(await serviceStatus(target, deps));
    }
    if (options.action === "uninstall") {
        return printReport(await uninstallService(target, deps));
    }
    if (!existsSync(versionFile())) {
        say(
            "o serviço precisa da cópia instalada do runner, não do checkout: rode pnpm --filter runner install-bin e depois agent-board-runner service install"
        );
        return 1;
    }
    return printReport(
        await installService(
            {
                ...target,
                nodePath: process.execPath,
                cliPath: path.join(import.meta.dirname, "cli.ts"),
                pathEnv: process.env.PATH ?? "/usr/bin:/bin",
                slots: options.slots,
            },
            deps
        )
    );
}

export function main(
    argv: string[],
    platform: NodeJS.Platform = process.platform
): Promise<number> {
    const parsed = parseArgs(argv);
    if (parsed.command === "error") {
        process.stderr.write(`${parsed.message}\n`);
        return Promise.resolve(EXIT_USAGE);
    }
    if (parsed.command === "version") {
        process.stdout.write(`${runnerVersion()}\n`);
        return Promise.resolve(0);
    }
    // Before any credential is read: `list` converts the state of older runners on the way.
    if (platform === "win32") {
        process.stderr.write(`${NATIVE_WINDOWS_REFUSAL}\n`);
        return Promise.resolve(1);
    }
    if (parsed.command === "register") {
        return register(parsed);
    }
    if (parsed.command === "service") {
        return service(parsed);
    }
    if (parsed.command === "doctor") {
        return doctor();
    }
    return parsed.command === "list" ? list(parsed) : start(parsed);
}

function isEntryPoint(): boolean {
    const entry = process.argv[1];
    if (entry === undefined) {
        return false;
    }
    try {
        return import.meta.url === pathToFileURL(realpathSync(entry)).href;
    } catch {
        return false;
    }
}

if (isEntryPoint()) {
    main(process.argv.slice(2)).then((code) => process.exit(code));
}
