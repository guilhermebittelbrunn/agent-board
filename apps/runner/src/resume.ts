import { existsSync } from "node:fs";
import type { RunnerJob, RunnerResumeFailure } from "@repo/kanban-contract";
import { runGit } from "./git.ts";
import { markKeptWorktree } from "./leftovers.ts";
import type { SupervisorResult } from "./supervisor.ts";

const KEEPS_SESSION: ReadonlySet<SupervisorResult["exit"]> = new Set([
    "turn_limit",
    "usage_limited",
    "deadline",
]);

/** A resume the board started by itself; an unknown reason counts as a person's continuation. */
export const isAutomaticResume = (job: Pick<RunnerJob, "resume">): boolean =>
    job.resume?.reason === "usage_limited" || job.resume?.reason === "timeout";

/** The session ended in a way that lets the board resume it. */
export const keepsSession = (
    job: Pick<RunnerJob, "kind">,
    exit: SupervisorResult["exit"],
    sessionId: string | null
): boolean =>
    job.kind === "card" && sessionId !== null && KEEPS_SESSION.has(exit);

/** `--resume` found no conversation: the CLI fails before opening a session. */
export const sessionNeverOpened = (
    result: Pick<SupervisorResult, "exit" | "sessionId" | "turns" | "exitCode">
): boolean =>
    result.exit === "exited" &&
    result.sessionId === null &&
    result.turns === 0 &&
    result.exitCode !== 0;

const RESTART_CAUSE: Record<RunnerResumeFailure, string> = {
    worktree_gone: "a pasta da sessão anterior não existe mais nesta máquina",
    session_unavailable: "a sessão anterior não abriu",
};

export const restartNote = (why: RunnerResumeFailure): string =>
    `A etapa recomeçou do zero nesta execução: ${RESTART_CAUSE[why]}.`;

/**
 * Sets the old folder aside for the sweep. Its branch is detached first: a folder still on the
 * card's branch is removed when the new one is added, with whatever was not pushed.
 */
export async function setAsideWorktree(input: {
    keptDir: string;
    worktreeId: string;
    worktreeDir: string;
    repoDir: string;
    log: (line: string) => void;
}): Promise<void> {
    if (!existsSync(input.worktreeDir)) {
        return;
    }
    // `git switch --detach` refuses a folder cut in the middle of a merge.
    const detached = await runGit({
        args: ["update-ref", "--no-deref", "HEAD", "HEAD"],
        cwd: input.worktreeDir,
    });
    if (detached.code !== 0) {
        input.log(
            `aviso: não deu para soltar a branch da pasta anterior: ${detached.stderr.trim()}`
        );
    }
    await markKeptWorktree(input.keptDir, input.worktreeId, {
        repoDir: input.repoDir,
        keptAt: new Date().toISOString(),
    });
}
