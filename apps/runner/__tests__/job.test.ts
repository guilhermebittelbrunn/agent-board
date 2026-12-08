import { describe, expect, it } from "vitest";
import { isSafeJob } from "../src/job.ts";
import { jobFixture } from "./fixtures.ts";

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
});
