import { describe, expect, it, vi } from "vitest";
import { countSetupPlan } from "@/(shared)/lib/repo-setup/setup-plan";
import {
    repoSetupMapper,
    toRepoSetupDTO,
} from "@/(shared)/mappers/repo-setup.mapper";

vi.mock("@/(shared)/repositories/repo-setup.repository", () => ({
    repoSetupRepository: {
        findById: vi.fn(() => Promise.resolve(null)),
        deleteForRepository: vi.fn(() => Promise.resolve()),
        save: vi.fn(() => Promise.resolve()),
    },
}));

describe("repoSetupMapper", () => {
    it("falls back to failed on an unknown status and keeps the lease as ISO", () => {
        const record = repoSetupMapper.toDTO({
            id: "acme--loja",
            status: "weird",
            leaseUntil: new Date("2026-01-01T00:00:00Z"),
            createdAt: new Date("2026-01-01T00:00:00Z"),
            updatedAt: new Date("2026-01-01T00:00:00Z"),
            options: { baseBranch: "main" },
            progress: {
                step: "skills",
                skillsDone: ["a", "b"],
                skillsTotal: 5,
            },
        });
        expect(record.status).toBe("failed");
        expect(record.leaseUntil).toBe("2026-01-01T00:00:00.000Z");
        expect(record.runId).toBeNull();
        expect(toRepoSetupDTO(record).adaptation).toEqual({
            queuedAt: null,
            claimed: false,
        });
        expect(toRepoSetupDTO(record).progress).toEqual({
            step: "skills",
            skillsDone: 2,
            skillsTotal: 5,
        });
    });
});

describe("toRepoSetupDTO adaptation", () => {
    it("says when the run was queued and whether a runner took it", () => {
        const record = repoSetupMapper.toDTO({
            id: "acme--loja",
            status: "adapting",
            runId: "r1",
            options: { baseBranch: "main" },
        });
        const queuedAt = "2026-12-17T10:00:00.000Z";

        expect(
            toRepoSetupDTO(record, { queuedAt, runnerId: null }).adaptation
        ).toEqual({ queuedAt, claimed: false });
        expect(
            toRepoSetupDTO(record, { queuedAt, runnerId: "runnerA" }).adaptation
        ).toEqual({ queuedAt, claimed: true });
    });
});

describe("countSetupPlan", () => {
    it("counts created, sections, kept and new skills", () => {
        expect(
            countSetupPlan([
                { kind: "file", path: "a", status: "new", choosable: false },
                {
                    kind: "file",
                    path: "b",
                    status: "section",
                    choosable: false,
                },
                {
                    kind: "file",
                    path: "c",
                    status: "existing",
                    choosable: true,
                },
                {
                    kind: "skill",
                    name: "x",
                    source: "lock",
                    group: "g",
                    status: "new",
                },
                {
                    kind: "skill",
                    name: "y",
                    source: "lock",
                    group: "g",
                    status: "existing",
                },
            ])
        ).toEqual({ created: 1, sections: 1, kept: 1, skills: 1 });
    });
});
