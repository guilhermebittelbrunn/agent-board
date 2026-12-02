import { parseBoardConfig } from "@repo/kanban-contract";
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
});
