import type {
    CycleWorkOp,
    CycleWorkResult,
    StageVerification,
    StageVerify,
} from "@repo/kanban-contract";
import { type GitResult, runGit } from "./git.ts";
import { startCommand, treatOutput } from "./measure.ts";

/** Copies of the limits in `@repo/kanban-contract`. */
const MAX_CHANGED_FILES = 300;
const MAX_CONFLICT_FILES = 50;
const MAX_ERROR_MESSAGE = 500;
const MS_PER_MINUTE = 60_000;
const DEADLINE_RESERVE_MS = 60_000;
// Any other refusal, a repository rule or a missing credential, would fail the same way again.
const PUSH_RACE = /\[rejected\]|non-fast-forward|fetch first|cannot lock ref/;

export type MechanicalCycleWork = Extract<
    CycleWorkOp,
    { op: "integrate" | "finish" }
>;

export type CycleWorkInput = {
    work: MechanicalCycleWork;
    /** Already on the branch the operation publishes. */
    worktreeDir: string;
    install: string | null;
    verify: StageVerify | null;
    env: NodeJS.ProcessEnv;
    deadlineAt: Date;
    signal: AbortSignal;
    log: (line: string) => void;
    onSpawn?: (pid: number) => void;
    killGraceMs?: number;
};

export const cycleWorkError = (message: string): CycleWorkResult => ({
    status: "error",
    message: message.slice(0, MAX_ERROR_MESSAGE),
});

const lastLine = (result: GitResult): string =>
    result.stderr.trim().split("\n").at(-1) ?? "";

async function gitOutput(input: CycleWorkInput, ...args: string[]) {
    const result = await runGit({ args, cwd: input.worktreeDir });
    if (result.code !== 0) {
        throw new Error(`git ${args[0]}: ${lastLine(result)}`);
    }
    return result.stdout.trim();
}

const names = (output: string, max: number): string[] =>
    output.split("\n").filter(Boolean).slice(0, max);

async function run(input: CycleWorkInput, command: string, timeoutMs: number) {
    const budgetMs = Math.min(
        timeoutMs,
        input.deadlineAt.getTime() - Date.now() - DEADLINE_RESERVE_MS
    );
    if (budgetMs <= 0) {
        throw new Error(`sem tempo no prazo da execução para: ${command}`);
    }
    const started = startCommand(
        {
            command,
            cwd: input.worktreeDir,
            env: input.env,
            onSpawn: input.onSpawn,
            killGraceMs: input.killGraceMs,
        },
        budgetMs
    );
    input.signal.addEventListener("abort", started.stop, { once: true });
    const result = await started.done;
    input.signal.removeEventListener("abort", started.stop);
    if (input.signal.aborted) {
        throw new Error("execução interrompida");
    }
    return result;
}

async function measure(
    input: CycleWorkInput
): Promise<StageVerification | null> {
    if (input.verify === null) {
        return null;
    }
    if (input.install !== null) {
        input.log(`instalando dependências: ${input.install}`);
        const installed = await run(
            input,
            input.install,
            Number.POSITIVE_INFINITY
        );
        if (installed.exitCode !== 0) {
            throw new Error("A instalação do environment.install falhou.");
        }
    }
    input.log(`verificação começou: ${input.verify.command}`);
    const startedAt = Date.now();
    const result = await run(
        input,
        input.verify.command,
        input.verify.timeoutMinutes * MS_PER_MINUTE
    );
    const passed = !result.timedOut && result.exitCode === 0;
    const failed = result.timedOut ? "timed_out" : "failed";
    return {
        status: passed ? "passed" : failed,
        exitCode: result.exitCode,
        durationMs: Date.now() - startedAt,
        failures: passed ? 0 : 1,
        output: passed ? "" : treatOutput(result.output),
    };
}

/**
 * Brings the other side into the branch, measures it and publishes it. The push is never forced,
 * and running it again after a push finds nothing to merge.
 */
export async function runCycleWork(
    input: CycleWorkInput
): Promise<CycleWorkResult> {
    const { work } = input;
    const [branch, other] =
        work.op === "integrate"
            ? [work.taskBranch, work.cycleBranch]
            : [work.cycleBranch, work.base];
    const baseSha = await gitOutput(input, "rev-parse", `origin/${other}`);
    const merged = await runGit({
        args: ["merge", "--no-edit", baseSha],
        cwd: input.worktreeDir,
    });
    if (merged.code !== 0) {
        const files = names(
            await gitOutput(input, "diff", "--name-only", "--diff-filter=U"),
            MAX_CONFLICT_FILES
        );
        if (files.length === 0) {
            return cycleWorkError(`git merge: ${lastLine(merged)}`);
        }
        await gitOutput(input, "merge", "--abort");
        return { status: "conflict", files };
    }
    const verification = await measure(input);
    if (verification !== null && verification.status !== "passed") {
        return { status: "gate_failed", verification };
    }
    const headSha = await gitOutput(input, "rev-parse", "HEAD");
    const pushed = await runGit({
        args: ["push", "origin", `${headSha}:refs/heads/${branch}`],
        cwd: input.worktreeDir,
    });
    if (pushed.code !== 0) {
        return PUSH_RACE.test(pushed.stderr)
            ? { status: "stale" }
            : cycleWorkError(`git push: ${lastLine(pushed)}`);
    }
    const files = names(
        await gitOutput(
            input,
            "diff",
            "--name-only",
            `${baseSha}...${headSha}`
        ),
        MAX_CHANGED_FILES
    );
    return { status: "ready", headSha, baseSha, files, verification };
}
