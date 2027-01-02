import { describe, expect, it } from "vitest";
import {
    CYCLE_WORK_STAGE_KEY,
    cycleWorkOpSchema,
    cycleWorkResultSchema,
    nextCycleWork,
} from "../src";

const SHA_LENGTH = 40;
const REPOSITORY_STAGE_KEY = /^[a-z][a-z0-9-]*$/;
const sha = "a".repeat(SHA_LENGTH);
const integrate = {
    op: "integrate",
    slug: "first",
    taskBranch: "feat/first",
    cycleBranch: "cycle/2027-01-02-abcdef",
};

describe("cycleWorkOpSchema", () => {
    it("accepts an integration", () => {
        expect(cycleWorkOpSchema.parse(integrate)).toEqual(integrate);
    });

    it.each(["--force", "/x", "a..b", "a/", "a.lock", "a b"])(
        "refuses the ref %s",
        (taskBranch) => {
            expect(
                cycleWorkOpSchema.safeParse({ ...integrate, taskBranch })
                    .success
            ).toBe(false);
        }
    );

    it("keeps its stage key outside the format of a repository stage", () => {
        expect(REPOSITORY_STAGE_KEY.test(CYCLE_WORK_STAGE_KEY)).toBe(false);
    });
});

describe("cycleWorkResultSchema", () => {
    it("requires full shas on a ready branch", () => {
        const ready = {
            status: "ready",
            headSha: sha,
            baseSha: sha,
            files: ["a.ts"],
            verification: null,
        };
        expect(cycleWorkResultSchema.safeParse(ready).success).toBe(true);
        expect(
            cycleWorkResultSchema.safeParse({ ...ready, headSha: "abc" })
                .success
        ).toBe(false);
    });
});

describe("nextCycleWork", () => {
    const branch = { phase: "active" as const, activeRunId: null };
    const queued = (slug: string, queuedAt: string) => ({
        slug,
        integration: { step: "queued" as const, queuedAt },
    });
    const next = (overrides: Partial<Parameters<typeof nextCycleWork>[0]>) =>
        nextCycleWork({
            status: "running",
            branch,
            items: [queued("late", "2"), queued("early", "1")],
            ...overrides,
        });

    it("integrates in the order the tasks got ready", () => {
        expect(next({})).toEqual({ kind: "integrate", slug: "early" });
    });

    it("waits for a live run, a pause, a fix and a cycle without branch", () => {
        const none = { kind: "none" };
        expect(next({ branch: { ...branch, activeRunId: "r" } })).toEqual(none);
        expect(next({ status: "paused" })).toEqual(none);
        expect(next({ branch: null })).toEqual(none);
        expect(
            next({
                items: [
                    queued("early", "1"),
                    {
                        slug: "fixing",
                        integration: { step: "fixing", queuedAt: "0" },
                    },
                ],
            })
        ).toEqual(none);
    });

    it("finishes once the queue is empty", () => {
        const finishing = { ...branch, phase: "finishing" as const };
        expect(next({ branch: finishing, items: [] })).toEqual({
            kind: "finish",
        });
    });
});
