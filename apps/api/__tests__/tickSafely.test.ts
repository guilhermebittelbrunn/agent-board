import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { firestoreQuotaError } from "./firestoreFixtures";

const {
    tickMock,
    reconcileMock,
    resolveConflictsMock,
    fixChecksMock,
    logEventMock,
    scheduleMock,
    liveRunsMock,
    claimClockMock,
    emulatedMock,
} = vi.hoisted(() => ({
    tickMock: vi.fn(),
    reconcileMock: vi.fn(),
    resolveConflictsMock: vi.fn(),
    fixChecksMock: vi.fn(),
    logEventMock: vi.fn(),
    scheduleMock: vi.fn(),
    liveRunsMock: vi.fn(),
    claimClockMock: vi.fn(),
    emulatedMock: vi.fn(),
}));

vi.mock("@repo/auth/emulator", () => ({ isEmulated: () => emulatedMock() }));
vi.mock("@/(shared)/repositories/board.repository", () => ({
    boardRepository: {
        claimClock: (...args: unknown[]) => claimClockMock(...args),
    },
}));

const { releaseMock } = vi.hoisted(() => ({
    releaseMock: vi.fn(() => Promise.resolve()),
}));
vi.mock("@/(shared)/lib/orchestrator/release", () => ({
    processReleaseQueue: releaseMock,
}));
vi.mock("@/(shared)/lib/orchestrator/orchestrator", () => ({
    tick: (...args: unknown[]) => tickMock(...args),
    liveRunsOf: (...args: unknown[]) => liveRunsMock(...args),
}));
vi.mock("@/(shared)/lib/orchestrator/cycle-schedule", () => ({
    runDueCycleSchedule: (...args: unknown[]) => scheduleMock(...args),
}));
vi.mock("@/(shared)/lib/pull-request/pull-request-sync", () => ({
    reconcilePullRequests: (...args: unknown[]) => reconcileMock(...args),
}));
vi.mock("@/(shared)/lib/pull-request/pull-request-conflict", () => ({
    resolveConflictsAutomatically: (...args: unknown[]) =>
        resolveConflictsMock(...args),
}));
vi.mock("@/(shared)/lib/pull-request/pull-request-checks", () => ({
    fixChecksAutomatically: (...args: unknown[]) => fixChecksMock(...args),
}));
vi.mock("@repo/shared/utils/helpers/log", () => ({
    logEvent: (...args: unknown[]) => logEventMock(...args),
}));

const { tickSafely } = await import("@/(shared)/lib/orchestrator/tick-safely");

const board = { id: "b1" } as Parameters<typeof tickSafely>[0];
const sync = {
    revision: 1,
    activeRunCount: 0,
    pullRequestCheckedAt: null,
    clockMovedAt: null,
    releaseQueue: null,
};

beforeEach(() => {
    for (const mock of [
        tickMock,
        reconcileMock,
        resolveConflictsMock,
        fixChecksMock,
        logEventMock,
        scheduleMock,
        liveRunsMock,
        claimClockMock,
        emulatedMock,
        releaseMock,
    ]) {
        mock.mockReset();
    }
    tickMock.mockResolvedValue([]);
    reconcileMock.mockResolvedValue([]);
});

describe("tickSafely", () => {
    it("processes a release queue that is due, and nothing without one", async () => {
        await tickSafely(board, sync);
        expect(releaseMock).not.toHaveBeenCalled();

        await tickSafely(board, {
            ...sync,
            releaseQueue: {
                slugs: ["a"],
                attempts: 1,
                leaseUntil: null,
                nextAttemptAt: null,
            },
        });
        expect(releaseMock).toHaveBeenCalledWith("b1");
    });

    it("checks the pull requests with the counters of the guard after the tick", async () => {
        await tickSafely(board, sync);

        expect(reconcileMock).toHaveBeenCalledWith(
            board,
            sync,
            expect.any(Date)
        );
        expect(tickMock.mock.invocationCallOrder[0]).toBeLessThan(
            reconcileMock.mock.invocationCallOrder[0]
        );
    });

    it("runs the schedule after the tick and survives its failure", async () => {
        scheduleMock.mockRejectedValue(new Error("boom"));

        await expect(tickSafely(board, sync)).resolves.toEqual([]);

        expect(scheduleMock).toHaveBeenCalledWith(board, expect.any(Date));
        expect(tickMock.mock.invocationCallOrder[0]).toBeLessThan(
            scheduleMock.mock.invocationCallOrder[0]
        );
        expect(logEventMock).toHaveBeenCalledWith(
            "orchestrator",
            "cycle_schedule_failed",
            expect.anything()
        );
        expect(reconcileMock).toHaveBeenCalledTimes(1);
    });

    it("hands every checked card to the automatic conflict resolution", async () => {
        const checked = [{ id: "c1" }, { id: "c2" }];
        reconcileMock.mockResolvedValue(checked);

        await tickSafely(board, sync);

        expect(resolveConflictsMock.mock.calls.map((call) => call[1])).toEqual(
            checked
        );
    });

    it("runs the checks command after the conflict resolution, only when no conflict run started", async () => {
        const checked = [{ id: "c1" }, { id: "c2" }];
        reconcileMock.mockResolvedValue(checked);
        resolveConflictsMock.mockImplementation((_board, card) =>
            Promise.resolve(card.id === "c1")
        );

        await tickSafely(board, sync);

        expect(fixChecksMock.mock.calls.map((call) => call[1])).toEqual([
            checked[1],
        ]);
        expect(resolveConflictsMock.mock.invocationCallOrder[1]).toBeLessThan(
            fixChecksMock.mock.invocationCallOrder[0]
        );
    });

    it("answers the live runs the tick read, or null when it failed", async () => {
        const runs = [{ id: "r1" }];
        tickMock.mockResolvedValue(runs);
        await expect(tickSafely(board, sync)).resolves.toBe(runs);

        tickMock.mockRejectedValue(new Error("boom"));
        await expect(tickSafely(board, sync)).resolves.toBeNull();
    });

    it("checks the pull requests even when the tick failed", async () => {
        tickMock.mockRejectedValue(new Error("boom"));

        await tickSafely(board, sync);

        expect(reconcileMock).toHaveBeenCalledTimes(1);
        expect(logEventMock).toHaveBeenCalledWith(
            "orchestrator",
            "tick_failed",
            expect.anything()
        );
    });

    it("logs a failed check and carries on", async () => {
        reconcileMock.mockRejectedValue(new Error("boom"));

        await expect(tickSafely(board, sync)).resolves.toEqual([]);

        expect(logEventMock).toHaveBeenCalledWith(
            "github",
            "pull-request-reconcile-failed",
            expect.anything()
        );
    });

    it("lets a Firestore quota error of the tick or of the check rise", async () => {
        tickMock.mockRejectedValue(firestoreQuotaError());
        await expect(tickSafely(board, sync)).rejects.toThrow(
            "RESOURCE_EXHAUSTED"
        );

        tickMock.mockReset();
        reconcileMock.mockRejectedValue(firestoreQuotaError());
        await expect(tickSafely(board, sync)).rejects.toThrow(
            "RESOURCE_EXHAUSTED"
        );
    });
});

describe("tickSafely and the board clock", () => {
    const AT = new Date("2026-11-29T20:00:00.000Z");
    const LESS_THAN_A_MINUTE_MS = 59_999;
    const MINUTE_MS = 60_000;
    const counted = (clockMovedAt: Date | null) => ({
        revision: 1,
        activeRunCount: 1,
        pullRequestCheckedAt: null,
        clockMovedAt,
        releaseQueue: null,
    });
    const movedAgo = (ms: number) => counted(new Date(AT.getTime() - ms));
    const localRun = [{ id: "r1", executor: "local", status: "running" }];

    beforeEach(() => {
        vi.useFakeTimers({ now: AT, toFake: ["Date"] });
        claimClockMock.mockResolvedValue(true);
        liveRunsMock.mockResolvedValue(localRun);
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("moves a due board once it wins the lock", async () => {
        await tickSafely(board, movedAgo(MINUTE_MS));

        expect(claimClockMock).toHaveBeenCalledWith("b1", AT, MINUTE_MS);
        expect(tickMock).toHaveBeenCalledTimes(1);
        expect(liveRunsMock).not.toHaveBeenCalled();
    });

    it("moves once for two reads in the same minute", async () => {
        let movedAt: Date | null = null;
        claimClockMock.mockImplementation((_id, now: Date) => {
            movedAt = now;
            return Promise.resolve(true);
        });

        await tickSafely(board, counted(movedAt));
        vi.setSystemTime(AT.getTime() + LESS_THAN_A_MINUTE_MS);
        await tickSafely(board, counted(movedAt));

        expect(tickMock).toHaveBeenCalledTimes(1);
        expect(claimClockMock).toHaveBeenCalledTimes(1);
    });

    it("only reads the live runs inside the minute, keeping schedule and pull requests", async () => {
        const answered = await tickSafely(
            board,
            movedAgo(LESS_THAN_A_MINUTE_MS)
        );

        expect(answered).toBe(localRun);
        expect(claimClockMock).not.toHaveBeenCalled();
        expect(tickMock).not.toHaveBeenCalled();
        expect(scheduleMock).toHaveBeenCalledTimes(1);
        expect(reconcileMock).toHaveBeenCalledTimes(1);
    });

    it("only reads the live runs when another instance took the lock", async () => {
        claimClockMock.mockResolvedValue(false);

        await expect(tickSafely(board, counted(null))).resolves.toBe(localRun);

        expect(tickMock).not.toHaveBeenCalled();
    });

    it("asks no lock without counters or without a live run", async () => {
        await tickSafely(board);
        await tickSafely(board, sync);

        expect(tickMock).toHaveBeenCalledTimes(2);
        expect(claimClockMock).not.toHaveBeenCalled();
    });

    it.each([
        ["a fake run", { executor: "fake", status: "running" }, 1],
        ["a queued run", { executor: "local", status: "queued" }, 1],
        ["a running local run", { executor: "local", status: "running" }, 0],
    ])(
        "on the emulator, inside the minute, with %s",
        async (_label, run, ticks) => {
            emulatedMock.mockReturnValue(true);
            liveRunsMock.mockResolvedValue([run]);

            await tickSafely(board, movedAgo(LESS_THAN_A_MINUTE_MS));

            expect(tickMock).toHaveBeenCalledTimes(ticks);
        }
    );

    it("raises a quota error of the lock and logs any other failure of it", async () => {
        claimClockMock.mockRejectedValue(firestoreQuotaError());
        await expect(tickSafely(board, counted(null))).rejects.toThrow(
            "RESOURCE_EXHAUSTED"
        );

        claimClockMock.mockRejectedValue(new Error("boom"));
        await expect(tickSafely(board, counted(null))).resolves.toBeNull();
        expect(logEventMock).toHaveBeenCalledWith(
            "orchestrator",
            "tick_failed",
            expect.anything()
        );
    });
});
