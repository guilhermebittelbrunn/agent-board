import { parseBoardConfig } from "@repo/kanban-contract";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";

const { findCycleMock, enqueueMock, settleMock } = vi.hoisted(() => ({
    findCycleMock: vi.fn(),
    enqueueMock: vi.fn(),
    settleMock: vi.fn(),
}));

vi.mock("@/(shared)/repositories/cycle.repository", () => ({
    cycleRepository: {
        findInBoard: (...args: unknown[]) => findCycleMock(...args),
    },
}));
vi.mock("@/(shared)/repositories/run.repository", () => ({
    runRepository: {
        enqueueCycleRun: (...args: unknown[]) => enqueueMock(...args),
        settleCycleRun: (...args: unknown[]) => settleMock(...args),
    },
}));

vi.mock("@/(shared)/lib/orchestrator/cycle", () => ({
    advanceOnIntegration: vi.fn(),
    onCycleBranchClosed: vi.fn(),
}));

const { driveCycle, endCycleRun } = await import(
    "@/(shared)/lib/orchestrator/cycle-work"
);

const config = parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid).data;
const board = { id: "b1", config } as never;
const NOW = new Date("2027-01-02T04:00:00.000Z");
const cycle = {
    id: "c1",
    status: "running",
    startedBy: { userId: "u1", login: "octo" },
    branch: { name: "cycle/x", phase: "active", activeRunId: null },
    items: [
        {
            slug: "first",
            taskBranch: "feat/first",
            integration: { step: "queued", queuedAt: "1" },
        },
    ],
};

beforeEach(() => {
    findCycleMock.mockReset().mockResolvedValue(cycle);
    enqueueMock.mockReset().mockResolvedValue("r1");
    settleMock.mockReset().mockResolvedValue({ ignored: false, cycleId: "c1" });
});

describe("driveCycle", () => {
    it("queues the integration for the creator's runner, on the task branch", async () => {
        await expect(driveCycle(board, "c1", NOW)).resolves.toBe("r1");

        expect(enqueueMock.mock.calls[0]?.[0]).toMatchObject({
            cycleId: "c1",
            measuring: "first",
            run: {
                kind: "cycle",
                branch: "feat/first",
                triggeredBy: { userId: "u1" },
                cycleWork: { op: "integrate", cycleBranch: "cycle/x" },
            },
        });
    });

    it("queues nothing with dispatch paused or a cycle without branch", async () => {
        await driveCycle(
            { id: "b1", config, dispatchPause: {} } as never,
            "c1",
            NOW
        );
        findCycleMock.mockResolvedValue({ ...cycle, branch: null });
        await driveCycle(board, "c1", NOW);

        expect(enqueueMock).not.toHaveBeenCalled();
    });
});

describe("endCycleRun", () => {
    const end = (endReason: "runner_lost" | "stopped") =>
        endCycleRun({
            board,
            runId: "r1",
            outcome: "failed",
            endReason,
            now: NOW,
        });

    it("queues the same work again when the runner was lost", async () => {
        await end("runner_lost");

        expect(enqueueMock).toHaveBeenCalledTimes(1);
    });

    it("does not queue again a run the board stopped", async () => {
        await end("stopped");

        expect(enqueueMock).not.toHaveBeenCalled();
    });
});
