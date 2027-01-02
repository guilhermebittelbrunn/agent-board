import { spawn } from "node:child_process";
import os from "node:os";
import { sandboxSupport } from "./sandbox.ts";
import { type ServiceDeps, userSystemdProblem } from "./service.ts";

const MS_PER_SECOND = 1000;
const GIT_CREDENTIAL_TIMEOUT_S = 5;
export const GIT_CREDENTIAL_TIMEOUT_MS =
    GIT_CREDENTIAL_TIMEOUT_S * MS_PER_SECOND;

const WINDOWS_DRIVE_PATH = /^\/mnt\/[a-z]\//;
const NODE_TOOLS = ["node", "npm", "pnpm"];

export type GitCredential = "found" | "missing" | "timeout";

/**
 * Only the exit code is read: `git credential fill` writes the password to stdout, which is
 * never piped here. Its own process group, so a helper that hangs dies together with git.
 */
export function checkGitCredential(
    env: NodeJS.ProcessEnv = process.env,
    timeoutMs = GIT_CREDENTIAL_TIMEOUT_MS
): Promise<GitCredential> {
    return new Promise((resolve) => {
        const git = spawn("git", ["credential", "fill"], {
            cwd: os.homedir(),
            detached: true,
            stdio: ["pipe", "ignore", "ignore"],
            env: {
                ...env,
                GIT_TERMINAL_PROMPT: "0",
                GIT_ASKPASS: "",
                GCM_INTERACTIVE: "never",
            },
        });
        let timedOut = false;
        const timer = setTimeout(() => {
            timedOut = true;
            if (git.pid === undefined) {
                return;
            }
            try {
                process.kill(-git.pid, "SIGKILL");
            } catch {
                git.kill("SIGKILL");
            }
        }, timeoutMs);
        const settle = (result: GitCredential) => {
            clearTimeout(timer);
            resolve(result);
        };
        git.on("error", () => settle("missing"));
        git.on("exit", (code) => {
            if (timedOut) {
                settle("timeout");
                return;
            }
            settle(code === 0 ? "found" : "missing");
        });
        git.stdin.on("error", () => null);
        git.stdin.end("protocol=https\nhost=github.com\n\n");
    });
}

const CREDENTIAL_LINES: Record<GitCredential, string> = {
    found: "git: credencial para https://github.com encontrada",
    missing:
        "aviso: git sem credencial para https://github.com; rode gh auth login e gh auth setup-git",
    timeout: `aviso: não deu para conferir a credencial do git em ${GIT_CREDENTIAL_TIMEOUT_S} s`,
};

export type NoticeDeps = Pick<ServiceDeps, "exec" | "wsl" | "systemdBooted"> & {
    platform: NodeJS.Platform;
    find: (bin: string) => string | null;
    gitCredential: () => Promise<GitCredential>;
};

/** What `doctor` adds about this machine. None of it keeps the runner from claiming work. */
export async function machineNotices(deps: NoticeDeps): Promise<string[]> {
    const lines: string[] = [];
    if (deps.find("git") !== null) {
        lines.push(CREDENTIAL_LINES[await deps.gitCredential()]);
    }
    const sandbox = sandboxSupport(
        deps.platform,
        (bin) => deps.find(bin) !== null
    );
    if (!sandbox.ok) {
        lines.push(`aviso: sandbox indisponível. ${sandbox.reason}`);
    }
    if (deps.platform === "linux") {
        const systemd = await userSystemdProblem(deps);
        if (systemd !== null) {
            lines.push(`aviso: ${systemd.what}. ${systemd.fix}`);
        }
    }
    if (deps.wsl) {
        for (const tool of NODE_TOOLS) {
            const found = deps.find(tool);
            if (found !== null && WINDOWS_DRIVE_PATH.test(found)) {
                lines.push(
                    `aviso: ${tool} em uso é o do Windows (${found}); instale o Node dentro do Ubuntu`
                );
            }
        }
    }
    return lines;
}
