/** biome-ignore-all lint/style/noMagicNumbers: limits are the fixtures of these cases. */
import { describe, expect, it } from "vitest";
import { isSafeJob } from "../src/job.ts";
import { discoveryJobFixture, jobFixture } from "./fixtures.ts";

const repository = (owner: string, name: string) => ({
    repository: { owner, name, baseBranch: "main" },
});

describe("isSafeJob", () => {
    it("refuses . and .. as the repository owner or name", () => {
        for (const [owner, name] of [
            ["..", ".."],
            ["..", "sample-app"],
            ["agent-board-demo", ".."],
            [".", "sample-app"],
            ["agent-board-demo", "."],
        ]) {
            expect(isSafeJob(jobFixture(repository(owner, name)))).toBe(false);
        }
    });

    it("accepts names that only start with a dot", () => {
        expect(isSafeJob(jobFixture(repository("octo", ".github")))).toBe(true);
    });

    it("accepts a job without the protected branches, from an API that does not send them", () => {
        expect(
            isSafeJob(jobFixture({ protectedBranches: undefined as never }))
        ).toBe(true);
    });

    it("refuses an empty list of protected branches or one that is not a branch name", () => {
        for (const protectedBranches of [
            [],
            ["-x"],
            ["a..b"],
            ["a b"],
            ["main", "/x"],
        ]) {
            expect(isSafeJob(jobFixture({ protectedBranches }))).toBe(false);
        }
        expect(isSafeJob(jobFixture({ protectedBranches: [1] as never }))).toBe(
            false
        );
    });

    it("accepts a job with the secret scan off or without the field, and refuses a switch that is not a boolean", () => {
        expect(isSafeJob(jobFixture({ secretScan: { enabled: false } }))).toBe(
            true
        );
        expect(isSafeJob(jobFixture({ secretScan: undefined as never }))).toBe(
            true
        );
        for (const secretScan of [{ enabled: "x" }, null, "on"]) {
            expect(
                isSafeJob(jobFixture({ secretScan: secretScan as never }))
            ).toBe(false);
        }
    });

    it("accepts a continuation and a job without one", () => {
        const resume = { sessionId: "9f1c2d3e-aaaa-4bbb", worktreeId: "run1" };
        expect(isSafeJob(jobFixture({ resume }))).toBe(true);
        expect(isSafeJob(jobFixture({ resume: null }))).toBe(true);
        expect(isSafeJob(jobFixture({ resume: undefined }))).toBe(true);
    });

    it("refuses a session id that could become a flag or a worktree id that leaves worktrees/", () => {
        for (const resume of [
            { sessionId: "-x", worktreeId: "run1" },
            { sessionId: "a b", worktreeId: "run1" },
            { sessionId: "", worktreeId: "run1" },
            { sessionId: "abc", worktreeId: "../run1" },
            { sessionId: "abc", worktreeId: "a/b" },
            { sessionId: "abc", worktreeId: ".." },
            { sessionId: 1, worktreeId: "run1" },
        ]) {
            expect(isSafeJob(jobFixture({ resume: resume as never }))).toBe(
                false
            );
        }
    });

    it("refuses a continuation outside a card run", () => {
        expect(
            isSafeJob(
                discoveryJobFixture({
                    resume: { sessionId: "abc", worktreeId: "run1" },
                })
            )
        ).toBe(false);
    });
});

describe("isSafeJob with a verification", () => {
    const verify = { command: "pnpm test", timeoutMinutes: 10 };

    it("accepts none or a well formed one on a card job", () => {
        expect(isSafeJob(jobFixture({ verify: null }))).toBe(true);
        expect(isSafeJob(jobFixture({ verify }))).toBe(true);
    });

    it.each([
        { ...verify, command: "" },
        { ...verify, command: "x".repeat(501) },
        { ...verify, command: 1 },
        { ...verify, timeoutMinutes: 0 },
        { ...verify, timeoutMinutes: 61 },
        { ...verify, timeoutMinutes: 1.5 },
    ])("refuses %o", (bad) => {
        expect(isSafeJob(jobFixture({ verify: bad as never }))).toBe(false);
    });

    it("refuses one outside a card job", () => {
        expect(isSafeJob(discoveryJobFixture({ verify }))).toBe(false);
    });
});

describe("isSafeJob on a run of the cycle", () => {
    const cycleJob = jobFixture({
        kind: "cycle",
        slug: "",
        stageKey: "cycle_work",
        command: "/cycle-work",
        cycleWork: {
            op: "integrate",
            slug: "first",
            taskBranch: "feat/first",
            cycleBranch: "cycle/x",
        },
    });

    it("accepts an operation it runs and refuses the others", () => {
        expect(isSafeJob(cycleJob)).toBe(true);
        expect(
            isSafeJob({
                ...cycleJob,
                cycleWork: { op: "finish", cycleBranch: "-x", base: "main" },
            })
        ).toBe(false);
        expect(isSafeJob({ ...cycleJob, cycleWork: null })).toBe(false);
    });
});
