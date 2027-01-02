import path from "node:path";
import { type RunnerConfig, runnerPaths, shortRunnerId } from "./config.ts";
import { type CredentialPick, pickCredential } from "./credentials.ts";

export type ServicePlatform = "darwin" | "linux";

export type ServiceTarget = {
    platform: ServicePlatform;
    runnerId: string;
    runnerName: string;
    home: string;
};

export type ServiceSpec = ServiceTarget & {
    /** The Node that ran `install`; a service does not inherit the shell that finds `node`. */
    nodePath: string;
    cliPath: string;
    /** The `PATH` of the terminal that ran `install`, so `claude` and `git` resolve as there. */
    pathEnv: string;
    /** Written into the service only when above 1, so a default install keeps the file it had. */
    slots: number;
};

export type ExecResult = { code: number; stdout: string; stderr: string };

export type ServiceDeps = {
    exec: (
        file: string,
        args: string[],
        timeoutMs?: number
    ) => Promise<ExecResult>;
    readFile: (file: string) => Promise<string | null>;
    writeFile: (file: string, content: string) => Promise<void>;
    rm: (file: string) => Promise<void>;
    mkdir: (dir: string, mode?: number) => Promise<void>;
    exists: (file: string) => boolean;
    /** The pid of the live process running this runner, if any. */
    holder: (runnerId: string) => number | null;
    sleep: (ms: number) => Promise<void>;
    uid: number;
    user: string;
    homedir: string;
    xdgConfigHome: string | undefined;
    wsl: boolean;
    /** Whether systemd started this machine, which `/run/systemd/system` tells. */
    systemdBooted: boolean;
};

export type ServiceReport = { ok: boolean; lines: string[] };

/** Above the runner's 10 s grace to stop an agent plus the time to report the run as interrupted. */
export const SERVICE_STOP_TIMEOUT_S = 60;
/** A runner that keeps failing comes back at most once a minute, under the 2 min idle poll. */
export const SERVICE_RESTART_DELAY_S = 60;
const BOOTOUT_POLL_MS = 500;
const BOOTOUT_MARGIN_S = 5;
const SYSTEMD_PROBE_TIMEOUT_MS = 5000;
const MS_PER_SECOND = 1000;
const PRIVATE_DIR_MODE = 0o700;
const NODE_FLAGS = [
    "--experimental-strip-types",
    "--disable-warning=ExperimentalWarning",
];
const LAUNCHCTL = "launchctl";
const SYSTEMCTL = "systemctl";
const PLIST_NODE =
    /<key>ProgramArguments<\/key>\s*<array>\s*<string>([^<]*)<\/string>/;
const UNIT_EXEC_START = /^ExecStart=(.*)$/m;
const LAUNCHD_PID = /^\s*pid = (\d+)/m;
const UNSAFE_UNIT_WORD = /[\s"\\'$%;]/;
/** A runner id becomes part of a file name, a launchd label and a systemd unit name. */
export const SERVICE_RUNNER_ID = /^[A-Za-z0-9_-]+$/;
const CONTROL_CHARACTER = /\p{Cc}/u;

/**
 * A line break in a value written to the unit would start a directive of its own, and XML 1.0
 * has no way to carry most control characters.
 */
export function serviceInputProblem(
    target: ServiceTarget &
        Partial<Pick<ServiceSpec, "nodePath" | "cliPath" | "pathEnv">>
): string | null {
    if (!SERVICE_RUNNER_ID.test(target.runnerId)) {
        return `o id do runner (${JSON.stringify(target.runnerId)}) não serve como nome de serviço`;
    }
    const values = [
        target.runnerName,
        target.home,
        target.nodePath,
        target.cliPath,
        target.pathEnv,
    ];
    return values.some(
        (value) => value !== undefined && CONTROL_CHARACTER.test(value)
    )
        ? "o nome do runner, a pasta, o Node ou o PATH tem quebra de linha ou caractere de controle; o serviço não foi tocado"
        : null;
}

const refusal = (problem: string | null): ServiceReport | null =>
    problem === null ? null : { ok: false, lines: [problem] };

export function servicePlatform(platform: string): ServicePlatform | null {
    return platform === "darwin" || platform === "linux" ? platform : null;
}

export const serviceLabel = (runnerId: string): string =>
    `agent-board-runner.${shortRunnerId(runnerId)}`;

export const systemdUnitName = (runnerId: string): string =>
    `agent-board-runner-${shortRunnerId(runnerId)}.service`;

export const serviceLogFile = (home: string, runnerId: string): string =>
    path.join(runnerPaths(home).logs, `service-${shortRunnerId(runnerId)}.log`);

export function serviceFile(
    target: Pick<ServiceTarget, "platform" | "runnerId">,
    deps: Pick<ServiceDeps, "homedir" | "xdgConfigHome">
): string {
    if (target.platform === "darwin") {
        return path.join(
            deps.homedir,
            "Library",
            "LaunchAgents",
            `${serviceLabel(target.runnerId)}.plist`
        );
    }
    const config = deps.xdgConfigHome || path.join(deps.homedir, ".config");
    return path.join(
        config,
        "systemd",
        "user",
        systemdUnitName(target.runnerId)
    );
}

export function serviceProgram(spec: ServiceSpec): string[] {
    return [
        spec.nodePath,
        ...NODE_FLAGS,
        spec.cliPath,
        "start",
        "--runner",
        spec.runnerId,
        "--home",
        spec.home,
        ...(spec.slots > 1 ? ["--slots", String(spec.slots)] : []),
    ];
}

const escapeXml = (value: string): string =>
    value
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&apos;");

const unescapeXml = (value: string): string =>
    value
        .replaceAll("&lt;", "<")
        .replaceAll("&gt;", ">")
        .replaceAll("&quot;", '"')
        .replaceAll("&apos;", "'")
        .replaceAll("&amp;", "&");

const plistString = (value: string) => `<string>${escapeXml(value)}</string>`;

export function launchAgentPlist(spec: ServiceSpec): string {
    const log = escapeXml(serviceLogFile(spec.home, spec.runnerId));
    const args = serviceProgram(spec)
        .map((arg) => `        ${plistString(arg)}`)
        .join("\n");
    return [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
        '<plist version="1.0">',
        "<dict>",
        `    <key>Label</key>${plistString(serviceLabel(spec.runnerId))}`,
        "    <key>ProgramArguments</key>",
        "    <array>",
        args,
        "    </array>",
        `    <key>WorkingDirectory</key>${plistString(spec.home)}`,
        "    <key>EnvironmentVariables</key>",
        `    <dict><key>PATH</key>${plistString(spec.pathEnv)}</dict>`,
        "    <key>RunAtLoad</key><true/>",
        "    <key>KeepAlive</key><true/>",
        `    <key>ThrottleInterval</key><integer>${SERVICE_RESTART_DELAY_S}</integer>`,
        `    <key>ExitTimeOut</key><integer>${SERVICE_STOP_TIMEOUT_S}</integer>`,
        `    <key>StandardOutPath</key><string>${log}</string>`,
        `    <key>StandardErrorPath</key><string>${log}</string>`,
        "</dict>",
        "</plist>",
        "",
    ].join("\n");
}

/** systemd expands `%` specifiers in every value, and `$` variables in `ExecStart`, even inside quotes. */
const escapeUnitValue = (value: string): string => value.replaceAll("%", "%%");

function quoteUnitWord(value: string): string {
    const escaped = escapeUnitValue(value).replaceAll("$", () => "$$");
    if (!UNSAFE_UNIT_WORD.test(value)) {
        return escaped;
    }
    return `"${escaped.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`;
}

function unquoteUnitWord(line: string): string {
    const trimmed = line.trimStart();
    if (!trimmed.startsWith('"')) {
        return trimmed.split(" ")[0] ?? "";
    }
    let word = "";
    for (let index = 1; index < trimmed.length; index += 1) {
        const char = trimmed[index];
        if (char === "\\") {
            word += trimmed[index + 1] ?? "";
            index += 1;
        } else if (char === '"') {
            break;
        } else {
            word += char;
        }
    }
    return word;
}

export function systemdUserUnit(spec: ServiceSpec): string {
    const log = escapeUnitValue(serviceLogFile(spec.home, spec.runnerId));
    const pathEnv = `PATH=${escapeUnitValue(spec.pathEnv)}`;
    return [
        "[Unit]",
        `Description=agent-board runner ${escapeUnitValue(spec.runnerName)} (${shortRunnerId(spec.runnerId)})`,
        "",
        "[Service]",
        "Type=simple",
        `WorkingDirectory=${escapeUnitValue(spec.home)}`,
        `Environment="${pathEnv.replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`,
        `ExecStart=${serviceProgram(spec).map(quoteUnitWord).join(" ")}`,
        "Restart=always",
        `RestartSec=${SERVICE_RESTART_DELAY_S}`,
        // SIGTERM reaches only the runner, which stops its agent and reports the run; the final
        // SIGKILL still sweeps the whole cgroup.
        "KillMode=mixed",
        `TimeoutStopSec=${SERVICE_STOP_TIMEOUT_S}`,
        `StandardOutput=append:${log}`,
        `StandardError=append:${log}`,
        "",
        "[Install]",
        "WantedBy=default.target",
        "",
    ].join("\n");
}

/** The Node a service file points at, read back from what `install` wrote. */
export function serviceNodePath(
    platform: ServicePlatform,
    content: string
): string | null {
    if (platform === "darwin") {
        const match = PLIST_NODE.exec(content)?.[1];
        return match === undefined ? null : unescapeXml(match);
    }
    const line = UNIT_EXEC_START.exec(content)?.[1];
    if (line === undefined) {
        return null;
    }
    return unquoteUnitWord(line)
        .replaceAll("$$", () => "$")
        .replaceAll("%%", "%");
}

export type ServicePick =
    | CredentialPick
    | { ok: false; reason: "needs_runner" };

/**
 * A service is bound to one runner for good, so with several registered the person names it:
 * the "oldest free one" of `start` could change between reboots.
 */
export function pickServiceCredential(
    credentials: RunnerConfig[],
    wanted: string | null
): ServicePick {
    if (wanted === null && credentials.length > 1) {
        return { ok: false, reason: "needs_runner" };
    }
    return pickCredential(credentials, () => false, wanted);
}

const launchdDomain = (deps: Pick<ServiceDeps, "uid">) => `gui/${deps.uid}`;

const launchdService = (runnerId: string, deps: Pick<ServiceDeps, "uid">) =>
    `${launchdDomain(deps)}/${serviceLabel(runnerId)}`;

async function isLoaded(
    target: ServiceTarget,
    deps: ServiceDeps
): Promise<boolean> {
    if (target.platform === "darwin") {
        const printed = await deps.exec(LAUNCHCTL, [
            "print",
            launchdService(target.runnerId, deps),
        ]);
        return printed.code === 0;
    }
    const active = await deps.exec(SYSTEMCTL, [
        "--user",
        "is-active",
        systemdUnitName(target.runnerId),
    ]);
    return active.code === 0;
}

/** The pid the service manager holds for this runner, or `null` when it runs none. */
async function servicePid(
    target: ServiceTarget,
    deps: ServiceDeps
): Promise<number | null> {
    if (target.platform === "darwin") {
        const printed = await deps.exec(LAUNCHCTL, [
            "print",
            launchdService(target.runnerId, deps),
        ]);
        const pid = LAUNCHD_PID.exec(printed.stdout)?.[1];
        return printed.code === 0 && pid !== undefined ? Number(pid) : null;
    }
    const shown = await deps.exec(SYSTEMCTL, [
        "--user",
        "show",
        "-p",
        "MainPID",
        "--value",
        systemdUnitName(target.runnerId),
    ]);
    const pid = Number.parseInt(shown.stdout.trim(), 10);
    return shown.code === 0 && pid > 0 ? pid : null;
}

async function lingerHint(deps: ServiceDeps): Promise<string | null> {
    const shown = await deps.exec("loginctl", [
        "show-user",
        deps.user,
        "-p",
        "Linger",
    ]);
    return shown.code === 0 && shown.stdout.trim() === "Linger=no"
        ? `para o serviço subir sem login, rode uma vez: loginctl enable-linger ${deps.user}`
        : null;
}

/**
 * `bootstrap` fails while launchd still holds the old job, and the runner may take up to the
 * stop timeout to report the run it was doing.
 */
async function waitUnloaded(
    target: ServiceTarget,
    deps: ServiceDeps
): Promise<boolean> {
    const attempts =
        ((SERVICE_STOP_TIMEOUT_S + BOOTOUT_MARGIN_S) * MS_PER_SECOND) /
        BOOTOUT_POLL_MS;
    for (let attempt = 0; attempt < attempts; attempt += 1) {
        if (!(await isLoaded(target, deps))) {
            return true;
        }
        await deps.sleep(BOOTOUT_POLL_MS);
    }
    return false;
}

const failed = (what: string, result: ExecResult): ServiceReport => ({
    ok: false,
    lines: [
        `${what} falhou (código ${result.code}): ${(result.stderr || result.stdout).trim()}`,
    ],
});

const describe = (target: ServiceTarget) =>
    `${target.runnerName} (id ${shortRunnerId(target.runnerId)})`;

const serviceName = (target: ServiceTarget) =>
    target.platform === "darwin"
        ? serviceLabel(target.runnerId)
        : systemdUnitName(target.runnerId);

async function loadDarwin(
    spec: ServiceSpec,
    file: string,
    deps: ServiceDeps
): Promise<ExecResult> {
    await deps.exec(LAUNCHCTL, [
        "bootout",
        launchdService(spec.runnerId, deps),
    ]);
    await waitUnloaded(spec, deps);
    return deps.exec(LAUNCHCTL, ["bootstrap", launchdDomain(deps), file]);
}

async function loadLinux(
    spec: ServiceSpec,
    deps: ServiceDeps
): Promise<ServiceReport | null> {
    const unit = systemdUnitName(spec.runnerId);
    const steps: [string, string[]][] = [
        ["systemctl --user daemon-reload", ["--user", "daemon-reload"]],
        [`systemctl --user enable ${unit}`, ["--user", "enable", unit]],
        [`systemctl --user restart ${unit}`, ["--user", "restart", unit]],
    ];
    for (const [what, args] of steps) {
        const result = await deps.exec(SYSTEMCTL, args);
        if (result.code !== 0) {
            return failed(what, result);
        }
    }
    return null;
}

export type SystemdProblem = { what: string; fix: string };

/**
 * `show` answers even on a degraded system, where `is-system-running` exits non-zero and
 * services still run.
 */
export async function userSystemdProblem(
    deps: Pick<ServiceDeps, "exec" | "wsl" | "systemdBooted">
): Promise<SystemdProblem | null> {
    if (!deps.systemdBooted) {
        return deps.wsl
            ? {
                  what: "o systemd está desligado neste WSL",
                  fix: "Ponha systemd=true na seção [boot] de /etc/wsl.conf, rode wsl --shutdown no PowerShell e abra o Ubuntu de novo.",
              }
            : {
                  what: "o systemd não está rodando nesta máquina",
                  fix: "Deixe agent-board-runner start aberto num terminal.",
              };
    }
    const shown = await deps.exec(
        SYSTEMCTL,
        ["--user", "show", "-p", "Version", "--value"],
        SYSTEMD_PROBE_TIMEOUT_MS
    );
    return shown.code === 0
        ? null
        : {
              what: `o systemd do seu usuário não respondeu (${shown.stderr.trim()})`,
              fix: "Isso acontece em sessão aberta com su ou sudo: entre direto com o seu usuário e rode de novo.",
          };
}

export async function installService(
    spec: ServiceSpec,
    deps: ServiceDeps
): Promise<ServiceReport> {
    const refused = refusal(serviceInputProblem(spec));
    if (refused !== null) {
        return refused;
    }
    const systemd =
        spec.platform === "linux" ? await userSystemdProblem(deps) : null;
    if (systemd !== null) {
        return {
            ok: false,
            lines: [
                `${systemd.what}, então o serviço não foi instalado. ${systemd.fix}`,
            ],
        };
    }
    const holder = deps.holder(spec.runnerId);
    if (holder !== null && holder !== (await servicePid(spec, deps))) {
        return {
            ok: false,
            lines: [
                `${describe(spec)} está rodando num terminal (pid ${holder}); pare o start desse runner antes de instalar o serviço`,
            ],
        };
    }
    const file = serviceFile(spec, deps);
    const existed = deps.exists(file);
    await deps.mkdir(path.dirname(file));
    await deps.mkdir(runnerPaths(spec.home).logs, PRIVATE_DIR_MODE);
    if (spec.platform === "darwin") {
        await deps.writeFile(file, launchAgentPlist(spec));
        const bootstrap = await loadDarwin(spec, file, deps);
        if (bootstrap.code !== 0) {
            return failed(
                `launchctl bootstrap ${launchdDomain(deps)}`,
                bootstrap
            );
        }
    } else {
        await deps.writeFile(file, systemdUserUnit(spec));
        const failure = await loadLinux(spec, deps);
        if (failure !== null) {
            return failure;
        }
    }
    const lines = [
        `serviço ${serviceName(spec)} instalado para ${describe(spec)}; log em ${serviceLogFile(spec.home, spec.runnerId)}. Ele sobe sozinho no login e volta se cair.`,
    ];
    if (existed) {
        lines.push("serviço já existia; reiniciado com esta versão");
    }
    const linger = spec.platform === "linux" ? await lingerHint(deps) : null;
    if (linger !== null) {
        lines.push(linger);
    }
    return { ok: true, lines };
}

export async function uninstallService(
    target: ServiceTarget,
    deps: ServiceDeps
): Promise<ServiceReport> {
    const refused = refusal(serviceInputProblem(target));
    if (refused !== null) {
        return refused;
    }
    const file = serviceFile(target, deps);
    if (!(deps.exists(file) || (await isLoaded(target, deps)))) {
        return {
            ok: true,
            lines: [`nenhum serviço instalado para ${describe(target)}`],
        };
    }
    const lines = [
        `serviço ${serviceName(target)} removido; se o runner estava numa etapa, ela foi reportada como interrompida`,
    ];
    if (target.platform === "darwin") {
        await deps.exec(LAUNCHCTL, [
            "bootout",
            launchdService(target.runnerId, deps),
        ]);
        if (!(await waitUnloaded(target, deps))) {
            lines.push(
                `o launchd não encerrou o runner em ${SERVICE_STOP_TIMEOUT_S + BOOTOUT_MARGIN_S} s; confira com agent-board-runner service status`
            );
        }
        await deps.rm(file);
    } else {
        const unit = systemdUnitName(target.runnerId);
        await deps.exec(SYSTEMCTL, ["--user", "disable", "--now", unit]);
        await deps.rm(file);
        await deps.exec(SYSTEMCTL, ["--user", "daemon-reload"]);
    }
    return { ok: true, lines };
}

export async function serviceStatus(
    target: ServiceTarget,
    deps: ServiceDeps
): Promise<ServiceReport> {
    const refused = refusal(serviceInputProblem(target));
    if (refused !== null) {
        return refused;
    }
    const file = serviceFile(target, deps);
    const content = await deps.readFile(file);
    const pid = deps.holder(target.runnerId);
    const running = pid === null ? "parado" : `rodando (pid ${pid})`;
    if (content === null) {
        return {
            ok: true,
            lines: [`${describe(target)} · sem serviço · ${running}`],
        };
    }
    const loaded = (await isLoaded(target, deps))
        ? "carregado"
        : "não carregado";
    const lines = [
        `${describe(target)} · serviço instalado · ${loaded} · ${running} · log ${serviceLogFile(target.home, target.runnerId)}`,
    ];
    const nodePath = serviceNodePath(target.platform, content);
    if (nodePath !== null && !deps.exists(nodePath)) {
        lines.push(
            `o Node gravado no serviço (${nodePath}) não existe mais; rode agent-board-runner service install de novo`
        );
    }
    const linger = target.platform === "linux" ? await lingerHint(deps) : null;
    if (linger !== null) {
        lines.push(linger);
    }
    return { ok: true, lines };
}
