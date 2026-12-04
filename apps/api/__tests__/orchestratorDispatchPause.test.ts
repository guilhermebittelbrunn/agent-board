import { beforeEach, describe, expect, it, vi } from "vitest";
import type { RunRecord } from "@/(shared)/mappers/run.mapper";
import { NOW, runFixture } from "./runnerFixtures";

const {
    calls,
    pauseRepoMock,
    resumeRepoMock,
    listActiveMock,
    stopRunMock,
    pumpMock,
} = vi.hoisted(() => ({
    calls: [] as string[],
    pauseRepoMock: vi.fn(),
    resumeRepoMock: vi.fn(),
    listActiveMock: vi.fn(),
    stopRunMock: vi.fn(),
    pumpMock: vi.fn(),
}));

vi.mock("@/(shared)/repositories/board.repository", () => ({
    boardRepository: {
        pauseDispatches: (...args: unknown[]) => {
            calls.push("pause");
            return pauseRepoMock(...args);
        },
        resumeDispatches: (...args: unknown[]) => {
            calls.push("resume");
            return resumeRepoMock(...args);
        },
    },
}));

vi.mock("@/(shared)/repositories/run.repository", () => ({
    runRepository: {
        listActiveByBoard: (...args: unknown[]) => {
            calls.push("list");
            return listActiveMock(...args);
        },
    },
}));

vi.mock("@/(shared)/lib/orchestrator/orchestrator", () => ({
    stopRun: (...args: unknown[]) => {
        calls.push("stop");
        return stopRunMock(...args);
    },
    pumpBoard: (...args: unknown[]) => {
        calls.push("pump");
        return pumpMock(...args);
    },
}));

const { pauseDispatches, resumeDispatches } = await import(
    "@/(shared)/lib/orchestrator/dispatch-pause"
);

const BOARD = { id: "b1" } as Parameters<typeof pauseDispatches>[0]["board"];
const BY = { userId: "u1", login: "octo" };
const PAUSED_BOARD = {
    id: "b1",
    dispatchPause: { pausedAt: NOW.toISOString(), pausedBy: BY },
};

const active = (overrides: Partial<RunRecord>) => runFixture(overrides);

beforeEach(() => {
    calls.length = 0;
    for (const mock of [
        pauseRepoMock,
        resumeRepoMock,
        listActiveMock,
        stopRunMock,
        pumpMock,
    ]) {
        mock.mockReset();
    }
    pauseRepoMock.mockResolvedValue({ board: PAUSED_BOARD, changed: true });
    listActiveMock.mockResolvedValue([]);
    stopRunMock.mockResolvedValue({ ok: true });
});

describe("pauseDispatches", () => {
    it("refuses with BOARD_NOT_FOUND when the board is gone", async () => {
        pauseRepoMock.mockResolvedValue(null);

        const result = await pauseDispatches({
            board: BOARD,
            by: BY,
            stopRuns: true,
            now: NOW,
        });

        expect(result).toEqual({
            ok: false,
            code: "BOARD_NOT_FOUND",
            status: 404,
        });
        expect(listActiveMock).not.toHaveBeenCalled();
    });

    it("stores the pause before it lists runs, and stops only running card runs", async () => {
        listActiveMock.mockResolvedValue([
            active({ id: "r1", slug: "one", status: "running" }),
            active({ id: "r2", slug: "two", status: "queued" }),
            active({
                id: "r3",
                slug: "three",
                kind: "discovery",
                status: "running",
            }),
            active({ id: "r4", slug: "four", status: "running" }),
        ]);

        const result = await pauseDispatches({
            board: BOARD,
            by: BY,
            stopRuns: true,
            now: NOW,
        });

        expect(calls).toEqual(["pause", "list", "stop", "stop"]);
        expect(stopRunMock.mock.calls.map(([input]) => input.slug)).toEqual([
            "one",
            "four",
        ]);
        expect(stopRunMock.mock.calls[0]?.[0]).toMatchObject({
            board: PAUSED_BOARD,
            by: BY,
            now: NOW,
        });
        expect(result).toMatchObject({
            ok: true,
            stoppedRuns: 2,
            changed: true,
        });
    });

    it("counts only the stops that succeeded", async () => {
        listActiveMock.mockResolvedValue([
            active({ id: "r1", slug: "one", status: "running" }),
            active({ id: "r2", slug: "two", status: "running" }),
        ]);
        stopRunMock.mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({
            ok: false,
            code: "CARD_RUN_NOT_ACTIVE",
            status: 409,
        });

        const result = await pauseDispatches({
            board: BOARD,
            by: BY,
            stopRuns: true,
        });

        expect(result).toMatchObject({ ok: true, stoppedRuns: 1 });
    });

    it("does not list runs when the option is off", async () => {
        const result = await pauseDispatches({
            board: BOARD,
            by: BY,
            stopRuns: false,
        });

        expect(calls).toEqual(["pause"]);
        expect(result).toMatchObject({ ok: true, stoppedRuns: 0 });
    });

    it("reports an already paused board as unchanged", async () => {
        pauseRepoMock.mockResolvedValue({
            board: PAUSED_BOARD,
            changed: false,
        });

        const result = await pauseDispatches({
            board: BOARD,
            by: BY,
            stopRuns: false,
        });

        expect(result).toMatchObject({ ok: true, changed: false });
    });
});

describe("resumeDispatches", () => {
    it("refuses with BOARD_NOT_FOUND when the board is gone", async () => {
        resumeRepoMock.mockResolvedValue(null);

        const result = await resumeDispatches({ board: BOARD });

        expect(result).toMatchObject({ ok: false, code: "BOARD_NOT_FOUND" });
        expect(pumpMock).not.toHaveBeenCalled();
    });

    it("pumps the resumed board, not the one it was given", async () => {
        const resumed = { id: "b1", dispatchPause: null };
        resumeRepoMock.mockResolvedValue({ board: resumed, changed: true });

        const result = await resumeDispatches({ board: BOARD, now: NOW });

        expect(pumpMock).toHaveBeenCalledWith(resumed, NOW);
        expect(result).toEqual({ ok: true, board: resumed, changed: true });
    });

    it("pumps even when the board was not paused", async () => {
        const resumed = { id: "b1", dispatchPause: null };
        resumeRepoMock.mockResolvedValue({ board: resumed, changed: false });

        const result = await resumeDispatches({ board: BOARD });

        expect(pumpMock).toHaveBeenCalledTimes(1);
        expect(result).toMatchObject({ ok: true, changed: false });
    });
});
