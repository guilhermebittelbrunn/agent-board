import type { RunnerJob } from "@repo/kanban-contract";
import { isSafeSandbox } from "./sandbox.ts";

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ID = /^[A-Za-z0-9_-]{1,200}$/;
const SESSION_ID = /^[A-Za-z0-9][A-Za-z0-9-]{0,63}$/;
const COMMAND = /^\/[a-z][a-z0-9-]*$/;
const STAGE_KEY = /^[a-z][a-z0-9-]*$/;
const REPO_PART = /^[A-Za-z0-9._-]{1,100}$/;
const BRANCH = /^[A-Za-z0-9._/-]{1,200}$/;
/** Copy of `RUN_KINDS` in `@repo/kanban-contract`, which the CLI cannot import at run time. */
export const RUN_KINDS: readonly string[] = [
    "card",
    "discovery",
    "audit",
    "setup",
    "cycle",
];
/** Copy of `CYCLE_WORK_STAGE_KEY` in `@repo/kanban-contract`. */
export const CYCLE_WORK_STAGE_KEY = "cycle_work";
/** Copies of the `verify` limits in `@repo/kanban-contract`. */
export const MAX_VERIFY_COMMAND_LENGTH = 500;
export const MAX_VERIFY_TIMEOUT_MINUTES = 60;
const MODELS = ["opus", "sonnet", "haiku"];
const EFFORTS = ["low", "medium", "high", "xhigh", "max"];

function isGitRef(value: string): boolean {
    return (
        BRANCH.test(value) &&
        !value.startsWith("-") &&
        !value.startsWith("/") &&
        !value.includes("..") &&
        !value.endsWith("/") &&
        !value.endsWith(".lock")
    );
}

/** Where the task branch is born and what its work is compared against; the configuration stays on `baseBranch`. */
export const workBaseOf = (job: Pick<RunnerJob, "repository">): string =>
    job.repository.workBase ?? job.repository.baseBranch;

/** An API from before the list does not send it; when it comes, every entry has to be a branch name. */
function hasSafeProtectedBranches(job: RunnerJob): boolean {
    const branches: unknown = job.protectedBranches;
    return (
        branches === undefined ||
        (Array.isArray(branches) &&
            branches.length > 0 &&
            branches.every(
                (branch) => typeof branch === "string" && isGitRef(branch)
            ))
    );
}

function isSafeSecretScan(value: unknown): boolean {
    return (
        value === undefined ||
        (value !== null &&
            typeof value === "object" &&
            typeof (value as Record<string, unknown>).enabled === "boolean")
    );
}

/** Both reach `claude --resume` and a folder under `worktrees/`; a leading `-` or a `/` would escape that. */
function isSafeResume(value: unknown): boolean {
    if (value === undefined || value === null) {
        return true;
    }
    const resume = value as Record<string, unknown>;
    return (
        typeof resume.sessionId === "string" &&
        SESSION_ID.test(resume.sessionId) &&
        typeof resume.worktreeId === "string" &&
        ID.test(resume.worktreeId)
    );
}

/** Absent from an older API. Only a card stage has one. */
function isSafeVerify(job: RunnerJob): boolean {
    const value: unknown = job.verify;
    if (value === undefined || value === null) {
        return true;
    }
    const { command, timeoutMinutes } = value as Record<string, unknown>;
    return (
        (job.kind === "card" || job.kind === "cycle") &&
        typeof command === "string" &&
        command.length > 0 &&
        command.length <= MAX_VERIFY_COMMAND_LENGTH &&
        typeof timeoutMinutes === "number" &&
        Number.isInteger(timeoutMinutes) &&
        timeoutMinutes >= 1 &&
        timeoutMinutes <= MAX_VERIFY_TIMEOUT_MINUTES
    );
}

/** The operations this runner runs; another one is refused, so the board asks for an update. */
function isSafeCycleWork(job: RunnerJob): boolean {
    const work = job.cycleWork;
    if (job.kind !== "cycle") {
        return work === undefined || work === null;
    }
    if (work?.op === "integrate") {
        return isGitRef(work.taskBranch) && isGitRef(work.cycleBranch);
    }
    if (work?.op === "finish" || work?.op === "session") {
        return isGitRef(work.cycleBranch) && isGitRef(work.base);
    }
    return false;
}

/** Owner and name become folders under the runner's home, so `.` and `..` are refused. */
function isRepoPart(value: string): boolean {
    return REPO_PART.test(value) && value !== "." && value !== "..";
}

/**
 * Checks every field before it reaches git or a process. The API built the job, but the
 * runner hands these values to programs on this machine and does not trust the network.
 */
export function isSafeJob(job: RunnerJob): boolean {
    return (
        RUN_KINDS.includes(job.kind) &&
        ID.test(job.runId) &&
        (job.kind === "setup" ? job.boardId === "" : ID.test(job.boardId)) &&
        ID.test(job.cardId) &&
        (job.kind === "card" ? SLUG.test(job.slug) : job.slug === "") &&
        (job.kind === "cycle"
            ? job.stageKey === CYCLE_WORK_STAGE_KEY
            : STAGE_KEY.test(job.stageKey)) &&
        isSafeCycleWork(job) &&
        COMMAND.test(job.command) &&
        MODELS.includes(job.model) &&
        EFFORTS.includes(job.effort) &&
        Number.isInteger(job.maxTurns) &&
        job.maxTurns > 0 &&
        isGitRef(job.branch) &&
        isGitRef(job.repository.baseBranch) &&
        (job.repository.workBase === undefined ||
            isGitRef(job.repository.workBase)) &&
        hasSafeProtectedBranches(job) &&
        isSafeSandbox(job.sandbox) &&
        isSafeSecretScan(job.secretScan) &&
        isSafeResume(job.resume) &&
        isSafeVerify(job) &&
        (job.resume == null || job.kind === "card") &&
        isRepoPart(job.repository.owner) &&
        isRepoPart(job.repository.name) &&
        !Number.isNaN(Date.parse(job.deadlineAt)) &&
        job.runToken.startsWith("kbr_")
    );
}
