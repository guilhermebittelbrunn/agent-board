import { beforeEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";
import type { CycleRecord } from "@/(shared)/mappers/cycle.mapper";

const STARTED = "2026-11-27T22:00:00.000Z";
const FINISHED = "2026-11-27T22:05:00.000Z";
const NOW = new Date("2026-11-27T22:10:00.000Z");

const { applyAdvanceMock } = vi.hoisted(() => ({ applyAdvanceMock: vi.fn() }));

vi.mock("@/(shared)/repositories/cycle.repository", () => ({
    cycleRepository: {
        applyAdvance: applyAdvanceMock,
        startNextQueued: vi.fn(),
    },
}));
vi.mock("@/(shared)/lib/orchestrator/cycle-work", () => ({
    driveCycle: vi.fn(),
    endCycleRun: vi.fn(),
}));
vi.mock("@/(shared)/repositories/card.repository", () => ({
    cardRepository: {},
}));
vi.mock("@/(shared)/repositories/runner.repository", () => ({
    runnerRepository: {},
}));
vi.mock("@/(shared)/lib/board-notifications", () => ({
    notifyCycleFinished: vi.fn(),
}));
vi.mock("@/(shared)/lib/runner/runner-claim", () => ({
    isRunnerAvailable: vi.fn(),
}));
vi.mock("@/(shared)/lib/orchestrator/cycle-decisions", () => ({
    applyDecisionChanges: vi.fn(),
}));
vi.mock("@/(shared)/lib/orchestrator/executor-choice", () => ({
    chooseExecutorFor: vi.fn(),
}));
vi.mock("@/(shared)/lib/orchestrator/orchestrator", () => ({
    pumpBoard: vi.fn(),
    stopRun: vi.fn(),
    triggerStage: vi.fn(),
}));

const { reconcileCycle } = await import("@/(shared)/lib/orchestrator/cycle");

const board = {
    id: "b",
    config: SAMPLE_BOARD_CONFIGS.valid,
    repository: { owner: "o", name: "r" },
    stageSettings: {},
} as unknown as Parameters<typeof reconcileCycle>[0];

const person = { userId: "u", login: "dev" };

const cycle = (
    status: CycleRecord["status"],
    items: CycleRecord["items"]
): CycleRecord => ({
    id: "c1",
    boardId: "b",
    status,
    endReason: status === "stopped" ? "stopped" : null,
    origin: "manual",
    options: {
        until: "testing",
        concurrency: 1,
        onFailure: "skip",
        requestedExecutor: "auto",
    },
    executorPlan: [],
    items,
    queueChanges: [],
    startedBy: person,
    stoppedBy: null,
    pausedAt: status === "paused" ? STARTED : null,
    pausedBy: status === "paused" ? person : null,
    startedAt: STARTED,
    finishedAt: null,
    createdAt: STARTED,
    updatedAt: STARTED,
    deletedAt: null,
});

const item = (
    slug: string,
    status: CycleRecord["items"][number]["status"]
): CycleRecord["items"][number] => ({
    slug,
    cardId: `card-${slug}`,
    title: slug,
    status,
    code: null,
    startedAt: status === "pending" ? null : STARTED,
    endedAt: null,
    contendsOn: [],
    removedBy: null,
});

const finishedCard = (slug: string): CardRecord =>
    ({
        id: `card-${slug}`,
        slug,
        cycleId: null,
        activeRunId: null,
        state: "done",
        lastRun: { status: "success", finishedAt: FINISHED },
    }) as unknown as CardRecord;

describe("reconcileCycle", () => {
    beforeEach(() => {
        applyAdvanceMock.mockReset();
        applyAdvanceMock.mockResolvedValue(null);
    });

    it("leaves a free slot alone when the only pending item shares a file with a running one", async () => {
        const waiting = cycle("running", [
            { ...item("alpha", "running"), contendsOn: ["x.ts"] },
            { ...item("beta", "pending"), contendsOn: ["x.ts"] },
        ]);
        waiting.options.concurrency = 2;

        const held = { ...finishedCard("alpha"), cycleId: "c1" };

        expect(await reconcileCycle(board, waiting, [held], NOW)).toBe(false);
        expect(applyAdvanceMock).not.toHaveBeenCalled();
    });

    it("leaves a paused cycle with a free slot alone", async () => {
        const paused = cycle("paused", [item("alpha", "pending")]);

        expect(await reconcileCycle(board, paused, [], NOW)).toBe(false);
        expect(applyAdvanceMock).not.toHaveBeenCalled();
    });

    it("settles the running item of a paused cycle whose card already finished", async () => {
        const paused = cycle("paused", [
            item("alpha", "running"),
            item("beta", "pending"),
        ]);

        const advanced = await reconcileCycle(
            board,
            paused,
            [finishedCard("alpha")],
            NOW
        );

        expect(advanced).toBe(true);
        expect(applyAdvanceMock).toHaveBeenCalledTimes(1);
        const [, compute] = applyAdvanceMock.mock.calls[0] as [
            string,
            (state: CycleRecord) => {
                cycle: {
                    status: string;
                    items: { slug: string; status: string }[];
                };
                start: string[];
            },
        ];
        const result = compute(paused);
        expect(result.cycle.status).toBe("paused");
        expect(result.cycle.items[0]).toMatchObject({
            slug: "alpha",
            status: "done",
        });
        expect(result.start).toEqual([]);
    });

    it("leaves a paused cycle alone while its card still belongs to the cycle", async () => {
        const paused = cycle("paused", [item("alpha", "running")]);
        const held = { ...finishedCard("alpha"), cycleId: "c1" };

        expect(await reconcileCycle(board, paused, [held], NOW)).toBe(false);
        expect(applyAdvanceMock).not.toHaveBeenCalled();
    });

    it("settles the running item of a stopped cycle that still holds the board", async () => {
        const stopped = cycle("stopped", [
            item("alpha", "running"),
            item("beta", "skipped"),
        ]);

        const advanced = await reconcileCycle(
            board,
            stopped,
            [finishedCard("alpha")],
            NOW
        );

        expect(advanced).toBe(true);
        expect(applyAdvanceMock).toHaveBeenCalledTimes(1);
    });

    it("ignores a stopped cycle with no running item", async () => {
        const stopped = cycle("stopped", [
            item("alpha", "done"),
            item("beta", "skipped"),
        ]);

        expect(await reconcileCycle(board, stopped, [], NOW)).toBe(false);
        expect(applyAdvanceMock).not.toHaveBeenCalled();
    });

    it("fails an item whose card vanished after the grace period", async () => {
        const stuck = cycle("stopped", [item("alpha", "running")]);
        const later = new Date("2026-11-27T23:30:00.000Z");

        expect(await reconcileCycle(board, stuck, [], later)).toBe(true);
        expect(applyAdvanceMock).toHaveBeenCalledTimes(1);
    });
});
