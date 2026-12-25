import { BOARD_CLOCK_INTERVAL_MS } from "@repo/kanban-contract";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { firestoreQuotaError } from "./firestoreFixtures";

const { listBoardsMock, listMembersMock, tickMock, logEventMock, tasks } =
    vi.hoisted(() => ({
        listBoardsMock: vi.fn(),
        listMembersMock: vi.fn(),
        tickMock: vi.fn(),
        logEventMock: vi.fn(),
        tasks: [] as (() => Promise<void>)[],
    }));

vi.mock("next/server", () => ({
    after: (task: () => Promise<void>) => tasks.push(task),
}));
vi.mock("@/(shared)/repositories/board.repository", () => ({
    boardRepository: { listWithActiveRuns: () => listBoardsMock() },
}));
vi.mock("@/(shared)/repositories/board-member.repository", () => ({
    boardMemberRepository: {
        listActiveByUserId: (...args: unknown[]) => listMembersMock(...args),
    },
}));
vi.mock("@/(shared)/lib/orchestrator/tick-safely", () => ({
    isClockDue: (sync: { due: boolean }) => sync.due,
    tickSafely: (...args: unknown[]) => tickMock(...args),
}));
vi.mock("@repo/shared/utils/helpers/log", () => ({
    logEvent: (...args: unknown[]) => logEventMock(...args),
}));

const { moveClocksAfterResponse } = await import(
    "@/(shared)/lib/orchestrator/board-clock"
);

const active = (id: string, due = true) => ({ board: { id }, sync: { due } });
const member = (boardId: string, effectiveRole: string | null = "member") => ({
    boardId,
    effectiveRole,
});
const movedBoards = () => tickMock.mock.calls.map(([board]) => board.id);

let people = 0;
/** The memory of recent looks lives in the module, so each case is another person. */
const nextUser = () => {
    people += 1;
    return `u${people}`;
};

async function runAfterTasks() {
    for (const task of tasks.splice(0)) {
        await task();
    }
}

beforeEach(() => {
    tasks.length = 0;
    for (const mock of [
        listBoardsMock,
        listMembersMock,
        tickMock,
        logEventMock,
    ]) {
        mock.mockReset();
    }
    listBoardsMock.mockResolvedValue([active("b1"), active("b2")]);
    listMembersMock.mockResolvedValue([member("b1"), member("b2")]);
});

describe("moveClocksAfterResponse", () => {
    it("does no work before the response is sent", () => {
        moveClocksAfterResponse(nextUser());

        expect(tasks).toHaveLength(1);
        expect(listBoardsMock).not.toHaveBeenCalled();
    });

    it("moves only the boards the person can see", async () => {
        listBoardsMock.mockResolvedValue([
            active("mine"),
            active("lost-repository"),
            active("not-a-member"),
        ]);
        listMembersMock.mockResolvedValue([
            member("mine"),
            member("lost-repository", null),
        ]);
        const userId = nextUser();

        moveClocksAfterResponse(userId);
        await runAfterTasks();

        expect(listMembersMock).toHaveBeenCalledWith(userId);
        expect(movedBoards()).toEqual(["mine"]);
    });

    it("reads no membership when every live board moved inside the minute", async () => {
        listBoardsMock.mockResolvedValue([active("b1", false)]);

        moveClocksAfterResponse(nextUser());
        await runAfterTasks();

        expect(listMembersMock).not.toHaveBeenCalled();
        expect(tickMock).not.toHaveBeenCalled();
    });

    it("looks once a minute for the same person", () => {
        vi.useFakeTimers({ toFake: ["Date"] });
        try {
            const userId = nextUser();
            moveClocksAfterResponse(userId);
            moveClocksAfterResponse(userId);
            expect(tasks).toHaveLength(1);

            vi.advanceTimersByTime(BOARD_CLOCK_INTERVAL_MS);
            moveClocksAfterResponse(userId);
            expect(tasks).toHaveLength(2);
        } finally {
            vi.useRealTimers();
        }
    });

    it("counts the minute from the end of the move, not from the call", async () => {
        const moveMs = 5000;
        vi.useFakeTimers({ toFake: ["Date"] });
        try {
            const userId = nextUser();
            moveClocksAfterResponse(userId);
            vi.advanceTimersByTime(moveMs);
            await runAfterTasks();

            vi.advanceTimersByTime(BOARD_CLOCK_INTERVAL_MS - moveMs);
            moveClocksAfterResponse(userId);
            expect(tasks).toHaveLength(0);

            vi.advanceTimersByTime(moveMs);
            moveClocksAfterResponse(userId);
            expect(tasks).toHaveLength(1);
        } finally {
            vi.useRealTimers();
        }
    });

    it.each([
        ["a common error", new Error("boom")],
        ["a quota error", firestoreQuotaError()],
    ])("keeps %s inside the callback, logging it", async (_label, error) => {
        listBoardsMock.mockRejectedValue(error);

        moveClocksAfterResponse(nextUser());
        await expect(runAfterTasks()).resolves.toBeUndefined();

        expect(logEventMock).toHaveBeenCalledWith(
            "orchestrator",
            "clock_failed",
            { name: (error as Error).name }
        );
    });

    it("stops at the first board that runs out of quota", async () => {
        tickMock.mockRejectedValue(firestoreQuotaError());

        moveClocksAfterResponse(nextUser());
        await runAfterTasks();

        expect(tickMock).toHaveBeenCalledTimes(1);
    });

    it("goes on to the next board when one tick answers that it failed", async () => {
        tickMock.mockResolvedValueOnce(null);

        moveClocksAfterResponse(nextUser());
        await runAfterTasks();

        expect(movedBoards()).toEqual(["b1", "b2"]);
    });
});
