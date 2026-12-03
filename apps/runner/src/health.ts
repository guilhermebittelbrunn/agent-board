import type { RunnerHealth } from "@repo/kanban-contract";
import type { ExecResult } from "./service.ts";

/** Copy of `RUNNER_HEALTH_INTERVAL_MS` from `@repo/kanban-contract` (see `config.ts`). */
export const HEALTH_INTERVAL_MS = 21_600_000;
/** A runner without a login looks again this often, so signing in again takes effect without a restart. */
export const BLOCKED_RECHECK_MS = 300_000;
/** Polls are at most 2 minutes apart; a longer gap means the machine slept or a stage just ran. */
export const CLOCK_GAP_MS = 600_000;
/** Copy of `MAX_RUNNER_VERSION_LENGTH` from `@repo/kanban-contract`: the board drops a longer report. */
export const MAX_REPORTED_TEXT = 100;
const EXEC_TIMEOUT_MS = 15_000;
const FIRST_LINE = /\r?\n/;

export const BLOCKED_NOTICE =
    "sem login válido do Claude Code: o runner segue ligado mas não pega etapas até claude auth login ou claude setup-token";

export type HealthDeps = {
    exec: (
        file: string,
        args: string[],
        timeoutMs: number
    ) => Promise<ExecResult>;
    nodeVersion: string;
    now: () => number;
};

type Login = RunnerHealth["login"];

const AUTH_METHOD_KIND: Record<string, Login["kind"]> = {
    "claude.ai": "interactive",
    oauth_token: "long_lived_token",
    api_key: "api_key",
    none: "none",
};

const cut = (text: string): string | null => {
    const first = text.split(FIRST_LINE)[0]?.trim().slice(0, MAX_REPORTED_TEXT);
    return first === undefined || first.trim() === "" ? null : first.trim();
};

const isoOrNull = (value: unknown): string | null => {
    if (typeof value !== "string") {
        return null;
    }
    const time = Date.parse(value);
    return Number.isNaN(time) ? null : new Date(time).toISOString();
};

/** Reads only `loggedIn`, `authMethod` and `loginExpiresAt`; the e-mail and organization stay out. */
export function loginOf(stdout: string, now: number): Login {
    let parsed: unknown;
    try {
        parsed = JSON.parse(stdout);
    } catch {
        return { status: "unknown", kind: "other", expiresAt: null };
    }
    const status = parsed as {
        loggedIn?: unknown;
        authMethod?: unknown;
        loginExpiresAt?: unknown;
    } | null;
    if (typeof status?.loggedIn !== "boolean") {
        return { status: "unknown", kind: "other", expiresAt: null };
    }
    if (!status.loggedIn) {
        return { status: "invalid", kind: "none", expiresAt: null };
    }
    const kind =
        typeof status.authMethod === "string"
            ? (AUTH_METHOD_KIND[status.authMethod] ?? "other")
            : "other";
    const expiresAt = isoOrNull(status.loginExpiresAt);
    const ended = expiresAt !== null && Date.parse(expiresAt) <= now;
    return { status: ended ? "invalid" : "valid", kind, expiresAt };
}

const UNKNOWN_LOGIN: Login = {
    status: "unknown",
    kind: "other",
    expiresAt: null,
};

/** `claudeCommand` is null in test mode (`--agent-command`), where the stub agent stands in for Claude. */
export async function checkHealth(
    deps: HealthDeps,
    claudeCommand: string | null
): Promise<RunnerHealth> {
    const run = (file: string, args: string[]) =>
        deps.exec(file, args, EXEC_TIMEOUT_MS);
    let claude: RunnerHealth["claude"] = { installed: true, version: null };
    let login = UNKNOWN_LOGIN;
    if (claudeCommand !== null) {
        const version = await run(claudeCommand, ["--version"]);
        claude =
            version.code === 0
                ? { installed: true, version: cut(version.stdout) }
                : { installed: false, version: null };
        if (claude.installed) {
            const auth = await run(claudeCommand, ["auth", "status", "--json"]);
            login = loginOf(auth.stdout, deps.now());
        }
    }
    const gitVersion = await run("git", ["--version"]);
    const ghVersion = await run("gh", ["--version"]);
    const ghAuth =
        ghVersion.code === 0 ? await run("gh", ["auth", "status"]) : null;
    return {
        claude,
        login,
        git:
            gitVersion.code === 0
                ? { installed: true, version: cut(gitVersion.stdout) }
                : { installed: false, version: null },
        gh: {
            installed: ghVersion.code === 0,
            authenticated: ghAuth?.code === 0,
        },
        node: { version: cut(deps.nodeVersion) },
    };
}

/** Copy of `runnerHealthBlocksWork` from `@repo/kanban-contract`; a test keeps them equal. */
export function blocksWork(health: RunnerHealth | null, now: number): boolean {
    if (health === null) {
        return false;
    }
    if (!health.claude.installed) {
        return true;
    }
    const ended =
        health.login.expiresAt !== null &&
        Date.parse(health.login.expiresAt) <= now;
    return health.login.status === "invalid" || ended;
}

const when = (iso: string) => new Date(iso).toLocaleString("pt-BR");

function loginLine(login: Login, now: number): string {
    const ended =
        login.expiresAt !== null && Date.parse(login.expiresAt) <= now;
    if (login.status === "invalid" || ended) {
        return login.kind === "none"
            ? "login: sem login válido"
            : "login: expirado ou inválido";
    }
    if (login.status === "unknown") {
        return "login: não foi possível conferir (claude auth status indisponível)";
    }
    if (login.kind === "interactive") {
        return login.expiresAt === null
            ? "login: interativo (claude.ai)"
            : `login: interativo (claude.ai), válido no máximo até ${when(login.expiresAt)}; para serviço prefira claude setup-token`;
    }
    const labels: Record<Login["kind"], string> = {
        interactive: "interativo (claude.ai)",
        long_lived_token: "token de longa duração",
        api_key: "chave de API",
        other: "tipo não reconhecido",
        none: "nenhum",
    };
    return `login: ${labels[login.kind]}`;
}

function ghLine(gh: RunnerHealth["gh"]): string {
    if (!gh.installed) {
        return "gh: não encontrado no PATH";
    }
    return gh.authenticated
        ? "gh: instalado e autenticado"
        : "gh: instalado, sem login (rode gh auth login)";
}

/** Lines for `doctor` and the runner's terminal, in the same words the board uses. */
export function describeHealth(health: RunnerHealth, now: number): string[] {
    return [
        health.claude.installed
            ? `Claude Code: ${health.claude.version ?? "versão desconhecida"}`
            : "Claude Code: não encontrado no PATH",
        loginLine(health.login, now),
        health.git.installed
            ? `git: ${health.git.version ?? "versão desconhecida"}`
            : "git: não encontrado no PATH",
        ghLine(health.gh),
        `Node: ${health.node.version ?? "versão desconhecida"}`,
    ];
}

export type HealthMonitor = {
    current(): RunnerHealth | null;
    /** Checks again when the interval passed, the clock jumped, or the runner is blocked and 5 min passed. */
    refreshIfDue(): Promise<RunnerHealth>;
};

function isDue(
    latest: RunnerHealth | null,
    age: number,
    gap: number,
    now: number
): boolean {
    return (
        latest === null ||
        age >= HEALTH_INTERVAL_MS ||
        gap > CLOCK_GAP_MS ||
        (blocksWork(latest, now) && age >= BLOCKED_RECHECK_MS)
    );
}

/** What the terminal shows for a report; the monitor prints it again only when it changes. */
function terminalLines(health: RunnerHealth, now: number): string[] {
    const lines = describeHealth(health, now);
    return blocksWork(health, now)
        ? [...lines, `${BLOCKED_NOTICE}; nova checagem em 5 min`]
        : lines;
}

export function createHealthMonitor(input: {
    check: () => Promise<RunnerHealth>;
    now: () => number;
    log: (line: string) => void;
}): HealthMonitor {
    let latest: RunnerHealth | null = null;
    let checkedAt = 0;
    let lastCallAt: number | null = null;
    let shown = "";
    return {
        current: () => latest,
        async refreshIfDue() {
            const now = input.now();
            const gap = lastCallAt === null ? 0 : now - lastCallAt;
            lastCallAt = now;
            if (latest !== null && !isDue(latest, now - checkedAt, gap, now)) {
                return latest;
            }
            latest = await input.check();
            checkedAt = input.now();
            const lines = terminalLines(latest, checkedAt);
            const signature = lines.join("\n");
            if (signature !== shown) {
                shown = signature;
                for (const line of lines) {
                    input.log(line);
                }
            }
            return latest;
        },
    };
}
