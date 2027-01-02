import { spawn } from "node:child_process";
import { stripVTControlCharacters } from "node:util";
import { redactHome } from "./report.ts";
import { maskSecrets } from "./secret-mask.ts";
import { trackGroup, untrackGroup } from "./supervisor.ts";

/** Copy of the limit in `@repo/kanban-contract` (see `config.ts`). */
export const VERIFICATION_OUTPUT_MAX = 8000;

const KILL_GRACE_MS = 5000;
const OUTPUT_BUFFER_MAX = 65_536;

export type CommandSpec = {
    command: string;
    cwd: string;
    env: NodeJS.ProcessEnv;
    onSpawn?: (pid: number) => void;
    killGraceMs?: number;
};

export type CommandResult = {
    exitCode: number | null;
    timedOut: boolean;
    output: string;
};

/** Masked before the cut, so a token split by it never slips under a pattern's minimum length. */
export const treatOutput = (raw: string): string =>
    maskSecrets(redactHome(stripVTControlCharacters(raw))).slice(
        -VERIFICATION_OUTPUT_MAX
    );

export function startCommand(
    input: CommandSpec,
    timeoutMs: number
): { done: Promise<CommandResult>; stop: () => void } {
    const graceMs = input.killGraceMs ?? KILL_GRACE_MS;
    const child = spawn("sh", ["-c", input.command], {
        cwd: input.cwd,
        env: input.env,
        stdio: ["ignore", "pipe", "pipe"],
        detached: true,
    });
    const { pid } = child;
    if (pid !== undefined) {
        trackGroup(pid);
        input.onSpawn?.(pid);
    }
    const signalGroup = (name: NodeJS.Signals) => {
        if (pid === undefined) {
            return;
        }
        try {
            process.kill(-pid, name);
        } catch {
            // The group is already gone.
        }
    };

    let output = "";
    for (const stream of [child.stdout, child.stderr]) {
        stream.setEncoding("utf8");
        stream.on("data", (chunk: string) => {
            output = (output + chunk).slice(-OUTPUT_BUFFER_MAX);
        });
    }

    let timedOut = false;
    let killTimer: NodeJS.Timeout | undefined;
    let drainTimer: NodeJS.Timeout | undefined;
    const stop = () => {
        signalGroup("SIGTERM");
        killTimer ??= setTimeout(() => signalGroup("SIGKILL"), graceMs);
    };
    const timeoutTimer = setTimeout(() => {
        timedOut = true;
        stop();
    }, timeoutMs);

    const done = new Promise<CommandResult>((resolve) => {
        const finish = (exitCode: number | null) => {
            clearTimeout(timeoutTimer);
            clearTimeout(killTimer);
            clearTimeout(drainTimer);
            if (pid !== undefined) {
                untrackGroup(pid);
            }
            resolve({
                exitCode: timedOut ? null : exitCode,
                timedOut,
                output,
            });
        };
        // A test server the command left behind would outlive it and hold the output open.
        child.on("exit", () => {
            clearTimeout(timeoutTimer);
            signalGroup("SIGKILL");
            drainTimer = setTimeout(() => {
                child.stdout.destroy();
                child.stderr.destroy();
            }, graceMs);
        });
        child.on("error", () => finish(null));
        child.on("close", (code) => finish(code));
    });
    return { done, stop };
}
