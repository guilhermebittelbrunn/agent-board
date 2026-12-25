import { spawn } from "node:child_process";
import { createWriteStream } from "node:fs";
import { createInterface } from "node:readline";
import type {
    RunEndReason,
    RunnerExit,
    RunnerLiveMessage,
} from "@repo/kanban-contract";
import { type LiveInbox, userInputLine } from "./live-messages.ts";
import {
    createTurnCounter,
    readStreamLine,
    type StreamEvent,
    UNKNOWN_CLI_ERROR,
} from "./turns.ts";
import type { UsageLimit } from "./usage-limit.ts";

type ResultEvent = Extract<
    ReturnType<typeof readStreamLine>,
    { kind: "result" }
>;

export type HeartbeatAnswer =
    | {
          active: boolean;
          endReason?: RunEndReason;
          messages?: RunnerLiveMessage[];
      }
    | { revoked: true };

function exitAskedBy(answer: HeartbeatAnswer): RunnerExit | null {
    if ("revoked" in answer) {
        return "error";
    }
    if (answer.active) {
        return null;
    }
    // The board may see the deadline before this clock does; the folder stays.
    return answer.endReason === "timeout" ? "deadline" : "stopped";
}

export type SupervisorResult = {
    exit: RunnerExit;
    turns: number;
    sessionId: string | null;
    durationMs: number;
    exitCode: number | null;
    costUsd: number | null;
    /** What the CLI said when the subscription's allowance ran out; `null` otherwise. */
    usageLimit: UsageLimit | null;
    /** The error Claude Code reported when the session broke; `null` otherwise. */
    cliError: string | null;
    /** Why the session log could not be written (`ENOSPC` on a full disk); `null` otherwise. */
    logFailure: string | null;
};

export type SupervisorInput = {
    command: string;
    args: string[];
    /** The first line of the session's input. */
    prompt: string;
    /** Board comments written into the session while it runs. */
    inbox: LiveInbox;
    /** The session took one of them; an extra heartbeat follows at once. */
    onDelivered?: (message: RunnerLiveMessage) => void;
    cwd: string;
    env: NodeJS.ProcessEnv;
    maxTurns: number;
    deadlineAt: Date;
    heartbeat: (turns: number) => Promise<HeartbeatAnswer>;
    logFile: string;
    signal: AbortSignal;
    /** Every line of the session's stream-json, as it arrives. */
    onLine?: (line: string) => void;
    /** What the session writes to stderr, such as the CLI's own warnings. */
    onStderr?: (text: string) => void;
    onSpawn?: (pid: number) => void;
    heartbeatIntervalMs?: number;
    killGraceMs?: number;
};

/** Copy of `RUNNER_HEARTBEAT_MS` from `@repo/kanban-contract` (see `config.ts`). */
export const DEFAULT_HEARTBEAT_MS = 30_000;
const DEFAULT_KILL_GRACE_MS = 10_000;

const liveGroups = new Set<number>();

/** A process group started outside the supervisor that must die with the runner too. */
export const trackGroup = (pid: number): void => {
    liveGroups.add(pid);
};
export const untrackGroup = (pid: number): void => {
    liveGroups.delete(pid);
};

/** For a runner that exits at once (second Ctrl+C): no agent outlives it with the run token. */
export function killAgentsNow(): void {
    for (const pid of liveGroups) {
        try {
            process.kill(-pid, "SIGKILL");
        } catch {
            // The group is already gone.
        }
    }
    liveGroups.clear();
}

/**
 * How the session ended. A usage limit the CLI wrote as a message, with a failing exit code
 * and no result line to say so, still ends as `usage_limited`.
 */
function closingOf(input: {
    reason: RunnerExit | null;
    sessionLimit: UsageLimit | null;
    exitCode: number | null;
    failed: boolean;
}): { exit: RunnerExit; usageLimit: UsageLimit | null } {
    const { reason, sessionLimit } = input;
    const endedWithLimit =
        reason === null &&
        sessionLimit !== null &&
        input.exitCode !== null &&
        input.exitCode !== 0;
    if (reason !== null) {
        return {
            exit: reason,
            usageLimit: reason === "usage_limited" ? sessionLimit : null,
        };
    }
    if (endedWithLimit) {
        return { exit: "usage_limited", usageLimit: sessionLimit };
    }
    return { exit: input.failed ? "error" : "exited", usageLimit: null };
}

/**
 * Follows the error Claude Code reported. A normal message clears it, and a session that died
 * before writing its result keeps the one of its last message.
 */
function createCliErrorReader() {
    let messageError: string | null = null;
    let resultFailure: string | null | undefined;
    return {
        observe(event: StreamEvent | null): void {
            if (event?.kind === "assistant") {
                messageError = event.error;
            }
            if (event?.kind === "result") {
                resultFailure =
                    event.failure === UNKNOWN_CLI_ERROR
                        ? (messageError ?? UNKNOWN_CLI_ERROR)
                        : event.failure;
            }
        },
        closing(exit: RunnerExit, exitCode: number | null): string | null {
            // `error` means the runner stopped the session itself, so the CLI is not the cause.
            if (exit !== "exited") {
                return null;
            }
            if (resultFailure !== undefined) {
                return resultFailure;
            }
            const crashed = exitCode !== null && exitCode !== 0;
            return crashed ? messageError : null;
        },
    };
}

/**
 * Runs the agent and stops it for the first reason that comes: too many turns, a stop or
 * revocation seen on the heartbeat, the stage deadline, or Ctrl+C. The child gets its own
 * process group so the tools it started die with it.
 */
export function superviseAgent(
    input: SupervisorInput
): Promise<SupervisorResult> {
    const startedAt = Date.now();
    const counter = createTurnCounter();
    const log = createWriteStream(input.logFile, { flags: "a", mode: 0o600 });
    const child = spawn(input.command, input.args, {
        cwd: input.cwd,
        env: input.env,
        stdio: ["pipe", "pipe", "pipe"],
        detached: true,
    });
    const pid = child.pid;
    if (pid !== undefined) {
        liveGroups.add(pid);
        input.onSpawn?.(pid);
    }

    // A session that dies with input still being written answers EPIPE; unheard, it would end the
    // runner and every other stage it is running.
    child.stdin.on("error", () => null);
    const write = (line: string) => {
        if (child.stdin.writable) {
            child.stdin.write(`${line}\n`);
        }
    };
    write(userInputLine(input.prompt));

    let reason: RunnerExit | null = null;
    let costUsd: number | null = null;
    let sessionLimit: UsageLimit | null = null;
    let logFailure: string | null = null;
    const cliError = createCliErrorReader();
    let killTimer: NodeJS.Timeout | null = null;

    const signalGroup = (name: NodeJS.Signals) => {
        if (child.pid === undefined) {
            return;
        }
        try {
            process.kill(-child.pid, name);
        } catch {
            child.kill(name);
        }
    };

    const stop = (why: RunnerExit) => {
        if (reason !== null) {
            return;
        }
        reason = why;
        signalGroup("SIGTERM");
        killTimer = setTimeout(
            () => signalGroup("SIGKILL"),
            input.killGraceMs ?? DEFAULT_KILL_GRACE_MS
        );
        killTimer.unref();
    };

    // Without a listener, a failed write (a full disk) throws out of the runner and leaves the
    // detached agent running unsupervised. Every write the session makes next fails the same way.
    log.on("error", (error: NodeJS.ErrnoException) => {
        logFailure ??= error.code ?? error.message;
        stop("error");
    });

    const beat = () => {
        input
            .heartbeat(counter.turns)
            .then((answer) => {
                const exit = exitAskedBy(answer);
                if (exit !== null) {
                    stop(exit);
                } else if (reason === null && "messages" in answer) {
                    for (const line of input.inbox.accept(
                        answer.messages ?? []
                    )) {
                        write(line);
                    }
                }
            })
            .catch(() => null);
    };

    /**
     * The first result ends the input, and the CLI exits once it answered what it has. After a
     * limit, a message still queued would open another segment with a limit of its own, so the
     * session is killed instead.
     */
    const endInput = (limit: RunnerExit | null) => {
        if (limit !== null) {
            if (input.inbox.hasQueued()) {
                stop(limit);
            } else {
                reason ??= limit;
            }
        }
        input.inbox.close();
        child.stdin.end();
    };

    const onResult = (event: ResultEvent) => {
        costUsd = event.costUsd;
        let limit: RunnerExit | null = event.maxTurnsReached
            ? "turn_limit"
            : null;
        if (event.usageLimit !== null) {
            sessionLimit = event.usageLimit;
            limit ??= "usage_limited";
        }
        endInput(limit);
    };

    const lines = createInterface({ input: child.stdout });
    lines.on("line", (line) => {
        log.write(`${line}\n`);
        // Output still buffered after a stop is logged but not counted, so the turns reported
        // are the ones the session had when the runner decided to stop it.
        input.onLine?.(line);
        const event =
            reason === null ? counter.observe(line) : readStreamLine(line);
        if (event?.kind === "assistant" && event.usageLimit !== null) {
            sessionLimit = event.usageLimit;
        }
        cliError.observe(event);
        const taken = reason === null ? input.inbox.observe(line) : null;
        if (taken !== null) {
            input.onDelivered?.(taken);
            beat();
        }
        if (event?.kind === "result") {
            onResult(event);
        }
        if (counter.turns > input.maxTurns) {
            stop("turn_limit");
        }
    });
    child.stderr.on("data", (chunk: Buffer) => {
        log.write(chunk);
        input.onStderr?.(chunk.toString("utf8"));
    });

    const heartbeatTimer = setInterval(
        beat,
        input.heartbeatIntervalMs ?? DEFAULT_HEARTBEAT_MS
    );

    const untilDeadline = Math.max(0, input.deadlineAt.getTime() - Date.now());
    const deadlineTimer = setTimeout(() => stop("deadline"), untilDeadline);

    const onAbort = () => stop("interrupted");
    if (input.signal.aborted) {
        onAbort();
    } else {
        input.signal.addEventListener("abort", onAbort, { once: true });
    }

    return new Promise((resolve) => {
        let settled = false;
        const finish = (exitCode: number | null, failed: boolean) => {
            if (settled) {
                return;
            }
            settled = true;
            if (pid !== undefined) {
                liveGroups.delete(pid);
            }
            clearInterval(heartbeatTimer);
            clearTimeout(deadlineTimer);
            if (killTimer !== null) {
                clearTimeout(killTimer);
            }
            input.signal.removeEventListener("abort", onAbort);
            log.end();
            const closing = closingOf({
                reason,
                sessionLimit,
                exitCode,
                failed,
            });
            resolve({
                exit: closing.exit,
                turns: counter.turns,
                sessionId: counter.sessionId,
                durationMs: Date.now() - startedAt,
                exitCode,
                costUsd,
                usageLimit: closing.usageLimit,
                cliError: cliError.closing(closing.exit, exitCode),
                logFailure,
            });
        };
        child.on("error", () => finish(null, true));
        child.on("close", (code) => finish(code, false));
    });
}
