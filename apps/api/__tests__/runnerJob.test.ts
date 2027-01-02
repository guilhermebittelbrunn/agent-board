import { parseBoardConfig, SANDBOX_BASE_DOMAINS } from "@repo/kanban-contract";
import { describe, expect, it } from "vitest";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";
import {
    toRunnerJob,
    toSetupRunnerJob,
    verifyGateOf,
} from "@/(shared)/lib/runner/runner-job";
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

    it("sends resume only for a continuation", () => {
        const board = { repository, config: parsed.data } as never;
        const plain = toRunnerJob(runFixture(), board, "kbr_run1_secret");
        const resumed = toRunnerJob(
            runFixture({
                continuation: {
                    fromRunId: "r0",
                    runnerId: "runnerA",
                    sessionId: "sess-1",
                    worktreeId: "r0",
                    number: 1,
                    runnerName: "laptop",
                    reason: "turn_limit",
                },
            }),
            board,
            "kbr_run1_secret"
        );

        expect(plain.resume).toBeNull();
        expect(resumed.resume).toEqual({
            sessionId: "sess-1",
            worktreeId: "r0",
            reason: "turn_limit",
        });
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

    it("targets the audit, with no slug, on the audit's own branch", () => {
        const job = toRunnerJob(
            runFixture({
                kind: "audit",
                auditId: "a1",
                cardId: "",
                slug: "",
                stageKey: "spec",
                command: "/spec",
                branch: "specs/backlog-audit-2026-12-07-a1",
            }),
            { repository, config: parsed.data } as never,
            "kbr_run1_secret"
        );

        expect(job).toMatchObject({
            kind: "audit",
            cardId: "a1",
            slug: "",
            branch: "specs/backlog-audit-2026-12-07-a1",
            discovery: null,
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

describe("toSetupRunnerJob", () => {
    const setup = {
        id: "acme--loja",
        repository: { owner: "acme", name: "loja" },
        options: { baseBranch: "develop", install: "pnpm install" },
    } as never;
    const run = runFixture({
        kind: "setup",
        setupId: "acme--loja",
        boardId: "",
        cardId: "",
        stageKey: "adapt",
        command: "/adapt-pipeline",
        branch: "chore/agent-board-setup",
        deadlineAt: "2026-12-17T11:00:00.000Z",
    });

    it("targets the setup, with no board, and protects the base branch", () => {
        const job = toSetupRunnerJob(run, setup, "kbr_run1_secret");

        expect(job).toMatchObject({
            kind: "setup",
            boardId: "",
            cardId: "acme--loja",
            slug: "",
            command: "/adapt-pipeline",
            branch: "chore/agent-board-setup",
            repository: { owner: "acme", name: "loja", baseBranch: "develop" },
            install: "pnpm install",
            resume: null,
        });
        expect(job.protectedBranches).toEqual([
            "main",
            "master",
            "production",
            "production-backup",
            "develop",
        ]);
        expect(job.secretScan).toEqual({ enabled: true });
    });
});

describe("the verification of a job", () => {
    const verify = { command: "pnpm test", timeoutMinutes: 10 };
    const board = { repository, config: parsed.data } as never;

    it("decides the gate from the runner and the sandbox", () => {
        const off = { sandbox: { enabled: false } } as never;
        const on = { sandbox: { enabled: true } } as never;

        expect(verifyGateOf({ verify: null }, off, true)).toBeNull();
        expect(verifyGateOf({ verify }, off, false)).toBe("runner_outdated");
        expect(verifyGateOf({ verify }, on, true)).toBe("sandbox");
        expect(verifyGateOf({ verify }, off, true)).toBe("on");
    });

    it.each([
        ["on", verify],
        ["sandbox", null],
        ["runner_outdated", null],
        [null, null],
    ] as const)("sends the command only with the gate %s", (gate, sent) => {
        const job = toRunnerJob(
            runFixture({ verify, verifyGate: gate }),
            board,
            "kbr_run1_secret"
        );

        expect(job.verify).toEqual(sent);
    });
});

describe("toRunnerJob on a work base", () => {
    const board = { repository, config: parsed.data } as never;

    it("sends it beside the configuration base and protects it", () => {
        const job = toRunnerJob(
            runFixture({ workBase: "cycle/x" }),
            board,
            "kbr_run1_secret"
        );

        expect(job.repository).toMatchObject({
            baseBranch: "main",
            workBase: "cycle/x",
        });
        expect(job.protectedBranches).toContain("cycle/x");
    });

    it("sends neither on a run from the base branch", () => {
        const job = toRunnerJob(runFixture(), board, "kbr_run1_secret");

        expect(job.repository).not.toHaveProperty("workBase");
        expect(job.protectedBranches).not.toContain("cycle/x");
    });
});
