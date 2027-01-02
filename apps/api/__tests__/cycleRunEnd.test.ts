import { parseBoardConfig } from "@repo/kanban-contract";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";

const runs = { settleCycleRun: vi.fn(), enqueueCycleRun: vi.fn() };
const cycles = { findInBoard: vi.fn(), closeBranch: vi.fn() };
const advance = vi.fn();

vi.mock("@/(shared)/repositories/run.repository", () => ({
    runRepository: runs,
}));
vi.mock("@/(shared)/repositories/cycle.repository", () => ({
    cycleRepository: cycles,
}));
vi.mock("@/(shared)/lib/orchestrator/cycle", () => ({
    advanceOnIntegration: advance,
    onCycleBranchClosed: vi.fn(),
}));

const { endCycleRun } = await import("@/(shared)/lib/orchestrator/cycle-work");

const NOW = new Date("2027-01-02T05:00:00.000Z");
const OVER_ANY_LIMIT = 100;
const config = parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid).data;
const board = { id: "board", config, stageSettings: {} } as never;
const timeout = () =>
    endCycleRun({
        board,
        runId: "run",
        outcome: "failed",
        endReason: "timeout",
        now: NOW,
    });
const settled = (failed: { slug: string | null; times: number }) =>
    runs.settleCycleRun.mockResolvedValue({
        ignored: false,
        cycleId: "cycle",
        failed,
    });

beforeEach(() => vi.resetAllMocks());

describe("a run of the cycle that ends with nothing measured", () => {
    it("takes the task out once the retry limit is passed", async () => {
        settled({ slug: "first", times: OVER_ANY_LIMIT });

        await timeout();

        expect(advance).toHaveBeenCalledWith(
            board,
            "cycle",
            [
                {
                    slug: "first",
                    result: "failed",
                    code: "CYCLE_ITEM_GATE_FAILED",
                },
            ],
            NOW
        );
    });

    it("leaves the finished branch ready once the retry limit is passed", async () => {
        settled({ slug: null, times: OVER_ANY_LIMIT });

        await timeout();

        expect(cycles.closeBranch).toHaveBeenCalledWith(
            expect.objectContaining({
                close: { phase: "ready", code: "CYCLE_FINISH_FAILED" },
            })
        );
    });

    it("queues the work again below the limit", async () => {
        settled({ slug: "first", times: 0 });

        await timeout();

        expect(cycles.findInBoard).toHaveBeenCalledWith("board", "cycle");
        expect(advance).not.toHaveBeenCalled();
    });
});
