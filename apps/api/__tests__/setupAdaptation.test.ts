import { beforeEach, describe, expect, it, vi } from "vitest";
import { runFixture } from "./runnerFixtures";

const mocks = vi.hoisted(() => ({
    finishRepoSetup: vi.fn(),
    findRun: vi.fn(),
    findSetup: vi.fn(),
    save: vi.fn(),
    check: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/(shared)/repositories/run.repository", () => ({
    runRepository: {
        finishRepoSetup: mocks.finishRepoSetup,
        findById: mocks.findRun,
        enqueueRepoSetup: vi.fn(),
    },
}));
vi.mock("@/(shared)/repositories/repo-setup.repository", () => ({
    repoSetupRepository: { findById: mocks.findSetup, save: mocks.save },
}));
vi.mock("@/(shared)/lib/github/github-client", () => ({
    getGithubClient: () => ({}),
}));
vi.mock("@/(shared)/lib/repo-setup/preset-source", () => ({
    loadPreset: () => Promise.resolve({ ref: "generic/v1.0.0" }),
}));
vi.mock("@/(shared)/lib/repo-setup/setup-writer", () => ({
    checkRepoSetup: (...args: unknown[]) => mocks.check(...args),
}));

const { completeRepoSetupRun, settleAdaptationRun, skipAdaptation } =
    await import("@/(shared)/lib/repo-setup/setup-adaptation");

const NOW = new Date("2026-12-17T12:00:00.000Z");

beforeEach(() => {
    for (const mock of Object.values(mocks)) {
        mock.mockReset();
    }
    mocks.finishRepoSetup.mockResolvedValue({
        ignored: false,
        setupId: "acme--loja",
    });
    mocks.findSetup.mockResolvedValue({ id: "acme--loja", presetRef: "x" });
});

describe("completeRepoSetupRun", () => {
    it("moves a successful adaptation to the check and runs it", async () => {
        const result = await completeRepoSetupRun({
            runId: "r1",
            outcome: "success",
            endReason: "agent",
            now: NOW,
        });

        expect(result).toEqual({ ignored: false });
        expect(mocks.finishRepoSetup).toHaveBeenCalledWith(
            expect.objectContaining({
                setup: { status: "checking", failure: null },
            })
        );
        expect(mocks.check).toHaveBeenCalledTimes(1);
    });

    it("fails the setup with the adaptation code on any other outcome, with no check", async () => {
        await completeRepoSetupRun({
            runId: "r1",
            outcome: "needs_input",
            endReason: "agent",
            now: NOW,
        });

        expect(mocks.finishRepoSetup).toHaveBeenCalledWith(
            expect.objectContaining({
                setup: {
                    status: "failed",
                    failure: {
                        code: "REPO_SETUP_ADAPTATION_FAILED",
                        detail: null,
                    },
                },
            })
        );
        expect(mocks.check).not.toHaveBeenCalled();
    });

    it("leaves a closed run alone", async () => {
        mocks.finishRepoSetup.mockResolvedValue({ ignored: true });

        const result = await completeRepoSetupRun({
            runId: "r1",
            outcome: "success",
            endReason: "agent",
            now: NOW,
        });

        expect(result).toEqual({ ignored: true });
        expect(mocks.check).not.toHaveBeenCalled();
    });

    it("fails the setup when the check itself breaks", async () => {
        mocks.check.mockRejectedValue(new Error("down"));

        await completeRepoSetupRun({
            runId: "r1",
            outcome: "success",
            endReason: "agent",
            now: NOW,
        });

        expect(mocks.save).toHaveBeenCalledWith(
            "acme--loja",
            expect.objectContaining({ status: "failed" }),
            expect.any(Date)
        );
    });
});

describe("skipAdaptation", () => {
    const by = { userId: "u1", login: "ana" };

    it("stops the live run and sends the setup to the check", async () => {
        await skipAdaptation({ id: "acme--loja", runId: "r1" }, by, NOW);

        expect(mocks.finishRepoSetup).toHaveBeenCalledWith(
            expect.objectContaining({
                runId: "r1",
                close: expect.objectContaining({
                    status: "stopped",
                    stoppedBy: by,
                }),
                setup: { status: "checking", failure: null },
            })
        );
        expect(mocks.save).not.toHaveBeenCalled();
    });

    it("moves the setup itself when the run already ended", async () => {
        mocks.finishRepoSetup.mockResolvedValue({ ignored: true });

        await skipAdaptation({ id: "acme--loja", runId: "r1" }, by, NOW);

        expect(mocks.save).toHaveBeenCalledWith(
            "acme--loja",
            { status: "checking", failure: null },
            NOW
        );
    });

    it("moves the setup itself when no run was queued", async () => {
        await skipAdaptation({ id: "acme--loja", runId: null }, by, NOW);

        expect(mocks.finishRepoSetup).not.toHaveBeenCalled();
        expect(mocks.save).toHaveBeenCalledTimes(1);
    });
});

describe("settleAdaptationRun", () => {
    const setup = { status: "adapting", runId: "r1" } as const;
    const live = {
        status: "running",
        executor: "local",
        startedAt: "2026-12-17T11:00:00.000Z",
    } as const;

    it("fails a run past its deadline", async () => {
        mocks.findRun.mockResolvedValue(
            runFixture({
                ...live,
                runnerId: "runner-1",
                deadlineAt: "2026-12-17T11:45:00.000Z",
            })
        );

        await settleAdaptationRun(setup, NOW);

        expect(mocks.finishRepoSetup).toHaveBeenCalledWith(
            expect.objectContaining({
                close: expect.objectContaining({ endReason: "timeout" }),
            })
        );
    });

    it("fails a run whose runner went silent", async () => {
        mocks.findRun.mockResolvedValue(
            runFixture({
                ...live,
                deadlineAt: "2026-12-17T12:30:00.000Z",
                runnerId: "runnerA",
                lastHeartbeatAt: "2026-12-17T11:50:00.000Z",
            })
        );

        await settleAdaptationRun(setup, NOW);

        expect(mocks.finishRepoSetup).toHaveBeenCalledWith(
            expect.objectContaining({
                close: expect.objectContaining({ endReason: "runner_lost" }),
            })
        );
    });

    it("leaves a run still waiting for a runner, and any other status", async () => {
        mocks.findRun.mockResolvedValue(
            runFixture({ ...live, deadlineAt: "2026-12-17T12:30:00.000Z" })
        );

        await settleAdaptationRun(setup, NOW);
        await settleAdaptationRun({ status: "ready", runId: "r1" }, NOW);

        expect(mocks.finishRepoSetup).not.toHaveBeenCalled();
    });
});
