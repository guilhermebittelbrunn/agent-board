import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { type CycleWorkInput, runCycleWork } from "../src/cycle-work.ts";
import { commitFile, git } from "./gitFixtures.ts";

const CYCLE = "cycle/x";
const TASK = "feat/task";
const DEADLINE_MS = 600_000;
const IDENTITY = {
    GIT_AUTHOR_NAME: "t",
    GIT_AUTHOR_EMAIL: "t@example.com",
    GIT_COMMITTER_NAME: "t",
    GIT_COMMITTER_EMAIL: "t@example.com",
};

let root = "";
let bare = "";
let work = "";

const head = (ref: string) => git(bare, "rev-parse", ref).trim();

/** A remote with the cycle branch and a task branch cut before the cycle moved. */
beforeEach(async () => {
    Object.assign(process.env, IDENTITY);
    root = await mkdtemp(path.join(os.tmpdir(), "runner-cycle-"));
    bare = path.join(root, "bare.git");
    work = path.join(root, "work");
    execFileSync("git", ["init", "-q", "--bare", "-b", "main", bare]);
    execFileSync("git", ["clone", "-q", bare, work], { stdio: "ignore" });
    git(work, "switch", "-q", "-c", "main");
    await commitFile(work, "base.txt", "base\n");
    git(work, "push", "-q", "origin", "main", `main:${CYCLE}`);
    git(work, "switch", "-q", "-c", TASK);
    await commitFile(work, "task.txt", "task\n");
    git(work, "push", "-q", "origin", TASK);
});

afterEach(async () => {
    for (const key of Object.keys(IDENTITY)) {
        Reflect.deleteProperty(process.env, key);
    }
    await rm(root, { recursive: true, force: true });
});

async function advanceCycle(file: string, text: string): Promise<void> {
    git(work, "switch", "-q", "-c", "earlier", `origin/${CYCLE}`);
    await commitFile(work, file, text);
    git(work, "push", "-q", "origin", `earlier:${CYCLE}`);
    git(work, "switch", "-q", TASK);
}

const integrate = (overrides: Partial<CycleWorkInput> = {}) =>
    runCycleWork({
        work: {
            op: "integrate",
            slug: "task",
            taskBranch: TASK,
            cycleBranch: CYCLE,
        },
        worktreeDir: work,
        install: null,
        verify: null,
        env: process.env,
        deadlineAt: new Date(Date.now() + DEADLINE_MS),
        signal: new AbortController().signal,
        log: () => null,
        ...overrides,
    });

describe("runCycleWork integrating a task", () => {
    it("merges the cycle, publishes the task branch and does not commit twice", async () => {
        await advanceCycle("other.txt", "other\n");

        const first = await integrate();

        expect(first).toMatchObject({
            status: "ready",
            headSha: head(TASK),
            baseSha: head(CYCLE),
            files: ["task.txt"],
            verification: null,
        });
        expect(await integrate()).toMatchObject({ headSha: head(TASK) });
    });

    it("aborts a conflict and leaves nothing behind", async () => {
        await advanceCycle("task.txt", "other\n");
        const before = head(TASK);

        expect(await integrate()).toEqual({
            status: "conflict",
            files: ["task.txt"],
        });
        expect(git(work, "status", "--porcelain")).toBe("");
        expect(head(TASK)).toBe(before);
    });

    it("does not push a branch the check refuses", async () => {
        await advanceCycle("other.txt", "other\n");
        const before = head(TASK);

        const result = await integrate({
            verify: { command: "echo broken; exit 1", timeoutMinutes: 1 },
        });

        expect(result).toMatchObject({
            status: "gate_failed",
            verification: { status: "failed", exitCode: 1 },
        });
        expect(head(TASK)).toBe(before);
    });

    it("reports a push that lost the race as stale", async () => {
        const other = path.join(root, "other");
        execFileSync("git", ["clone", "-q", bare, other]);
        git(other, "switch", "-q", TASK);
        await commitFile(other, "late.txt", "late\n");
        git(other, "push", "-q", "origin", TASK);
        await advanceCycle("other.txt", "other\n");
        git(work, "update-ref", `refs/remotes/origin/${TASK}`, "HEAD");

        expect(await integrate()).toEqual({ status: "stale" });
    });
});
