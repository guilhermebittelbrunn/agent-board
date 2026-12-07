import { parseBoardConfig, SANDBOX_BASE_DOMAINS } from "@repo/kanban-contract";
import { describe, expect, it } from "vitest";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";
import { toRunnerJob } from "@/(shared)/lib/runner/runner-job";
import { runFixture } from "./runnerFixtures";

const parsed = parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid);
if (!parsed.success) {
    throw new Error("sample config is invalid");
}
const repository = { owner: "agent-board-demo", name: "sample-app" };

describe("toRunnerJob", () => {
    it("sends the board's protected branches with the job", () => {
        const job = toRunnerJob(
            runFixture(),
            { repository, config: parsed.data } as never,
            "kbr_run1_secret"
        );

        expect(job.protectedBranches).toEqual([
            "main",
            "master",
            "production",
            "production-backup",
        ]);
    });

    it("follows the board's own list, not a fixed one", () => {
        const job = toRunnerJob(
            runFixture(),
            {
                repository,
                config: {
                    ...parsed.data,
                    baseBranch: "develop",
                    protectedBranches: ["develop", "release"],
                },
            } as never,
            "kbr_run1_secret"
        );

        expect(job.protectedBranches).toEqual(["develop", "release"]);
    });

    it("sends the sandbox off with the base domains when the board does not ask", () => {
        const job = toRunnerJob(
            runFixture(),
            { repository, config: parsed.data } as never,
            "kbr_run1_secret"
        );

        expect(job.sandbox).toEqual({
            enabled: false,
            allowedDomains: [...SANDBOX_BASE_DOMAINS],
        });
    });

    it("sends the board's extra domains after the base ones", () => {
        const job = toRunnerJob(
            runFixture(),
            {
                repository,
                config: {
                    ...parsed.data,
                    sandbox: { enabled: true, allowedDomains: ["pypi.org"] },
                },
            } as never,
            "kbr_run1_secret"
        );

        expect(job.sandbox).toEqual({
            enabled: true,
            allowedDomains: [...SANDBOX_BASE_DOMAINS, "pypi.org"],
        });
    });

    it("sends the board's secret scan switch, on unless the board turns it off", () => {
        const sendWith = (config: unknown) =>
            toRunnerJob(
                runFixture(),
                { repository, config } as never,
                "kbr_run1_secret"
            ).secretScan;

        expect(sendWith(parsed.data)).toEqual({ enabled: true });
        expect(
            sendWith({ ...parsed.data, secretScan: { enabled: false } })
        ).toEqual({ enabled: false });
    });
});
