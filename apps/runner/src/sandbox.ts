import { accessSync, constants } from "node:fs";
import path from "node:path";
import type { RunnerJob } from "@repo/kanban-contract";

/** Copy of `SANDBOX_DOMAIN` in `@repo/kanban-contract`, which the CLI cannot import at run time. */
export const SANDBOX_DOMAIN = /^(\*\.)?[a-z0-9-]+(\.[a-z0-9-]+)*(:\d{1,5})?$/i;
/** The board's 50 extra domains plus the base ones it adds before sending the job. */
export const MAX_JOB_SANDBOX_DOMAINS = 60;

const MACOS_SANDBOX = "/usr/bin/sandbox-exec";
const LINUX_SANDBOX_TOOLS = ["bwrap", "socat"];

export type SandboxSupport = { ok: true } | { ok: false; reason: string };

export type JobSandbox = RunnerJob["sandbox"];

/** An API from before the sandbox sends no block, which is the same as a board that does not ask. */
export function sandboxOf(job: Pick<RunnerJob, "sandbox">): JobSandbox {
    return job.sandbox ?? { enabled: false, allowedDomains: [] };
}

export function isSafeSandbox(sandbox: unknown): boolean {
    if (sandbox === undefined) {
        return true;
    }
    if (sandbox === null || typeof sandbox !== "object") {
        return false;
    }
    const { enabled, allowedDomains } = sandbox as Record<string, unknown>;
    return (
        typeof enabled === "boolean" &&
        Array.isArray(allowedDomains) &&
        allowedDomains.length <= MAX_JOB_SANDBOX_DOMAINS &&
        allowedDomains.every(
            (domain) =>
                typeof domain === "string" && SANDBOX_DOMAIN.test(domain)
        )
    );
}

/** The executable `bin` names: an absolute path as is, a bare name searched in `PATH`. */
export function findOnPath(
    bin: string,
    envPath = process.env.PATH ?? ""
): string | null {
    const candidates = path.isAbsolute(bin)
        ? [bin]
        : envPath
              .split(path.delimiter)
              .filter((dir) => dir !== "")
              .map((dir) => path.join(dir, bin));
    return (
        candidates.find((candidate) => {
            try {
                accessSync(candidate, constants.X_OK);
                return true;
            } catch {
                return false;
            }
        }) ?? null
    );
}

/** Whether `bin` runs here. */
export function onPath(bin: string, envPath = process.env.PATH ?? ""): boolean {
    return findOnPath(bin, envPath) !== null;
}

/**
 * Claude Code sandboxes Bash with Seatbelt on macOS and with bubblewrap plus socat on Linux;
 * no other platform has it. Checked before the session opens, so the card says what to install.
 */
export function sandboxSupport(
    platform: NodeJS.Platform,
    has: (bin: string) => boolean
): SandboxSupport {
    if (platform === "darwin") {
        return has(MACOS_SANDBOX)
            ? { ok: true }
            : {
                  ok: false,
                  reason: `Esta máquina macOS não tem ${MACOS_SANDBOX}, que o sandbox do Claude Code usa.`,
              };
    }
    if (platform === "linux") {
        const missing = LINUX_SANDBOX_TOOLS.filter((bin) => !has(bin));
        return missing.length === 0
            ? { ok: true }
            : {
                  ok: false,
                  reason: `Falta ${missing.join(" e ")} no PATH. Instale bubblewrap e socat nesta máquina (ex.: apt-get install bubblewrap socat) e rode a etapa de novo.`,
              };
    }
    return {
        ok: false,
        reason: `O sandbox do Claude Code não roda em ${platform}; use um runner em macOS ou Linux para este board.`,
    };
}

/**
 * Where a session must not look: the runner's credentials, the tokens of every run in progress
 * on this machine (`runs/`, of any board), the session logs and the credential file of older
 * runners, plus the SSH keys.
 */
export function deniedReadPaths(home: string): {
    dirs: string[];
    files: string[];
} {
    return {
        dirs: [
            path.join(home, "runners"),
            path.join(home, "runs"),
            path.join(home, "logs"),
            "~/.ssh",
        ],
        files: [path.join(home, "config.json")],
    };
}

/** In permission rules an absolute path takes two slashes; one slash is relative to the settings file. */
const ruleFor = (target: string): string =>
    target.startsWith("~/") ? target : `/${target}`;

export function readDenyRules(home: string): string[] {
    const { dirs, files } = deniedReadPaths(home);
    return [
        ...dirs.map((dir) => `Read(${ruleFor(dir)}/**)`),
        ...files.map((file) => `Read(${ruleFor(file)})`),
    ];
}

/**
 * The `sandbox` block of the session's settings. `allowUnsandboxedCommands: false` keeps the
 * model from asking to run a command outside it, which `--dangerously-skip-permissions` would
 * grant without a prompt, and `strictAllowlist` refuses a host outside the list instead of
 * asking nobody. The worktree's commits write to the clone's `.git`, outside the worktree, and
 * the upload script lives in the run's `bin`, inside the denied `runs/`: the narrower rule wins
 * in both. The clone's `config` and `hooks` stay read-only: the runner runs git on that clone
 * outside the sandbox, so a hook or a `core.fsmonitor` written there would run with its access.
 */
export function sandboxSettings(input: {
    home: string;
    runDir: string;
    gitCommonDir: string;
    apiUrl: string;
    allowedDomains: string[];
}): object {
    const { dirs, files } = deniedReadPaths(input.home);
    return {
        enabled: true,
        failIfUnavailable: true,
        allowUnsandboxedCommands: false,
        network: {
            strictAllowlist: true,
            allowedDomains: [
                ...new Set([
                    ...input.allowedDomains,
                    new URL(input.apiUrl).hostname,
                ]),
            ],
        },
        filesystem: {
            denyRead: [...dirs, ...files],
            allowRead: [path.join(input.runDir, "bin")],
            allowWrite: [input.gitCommonDir],
            denyWrite: [
                path.join(input.gitCommonDir, "config"),
                path.join(input.gitCommonDir, "hooks"),
            ],
        },
    };
}
