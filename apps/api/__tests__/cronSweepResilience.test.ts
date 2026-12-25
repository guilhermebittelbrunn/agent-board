import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

const { SECRET, tickMock, logEventMock } = vi.hoisted(() => ({
    SECRET: "a-test-only-cron-secret-of-enough-length",
    tickMock: vi.fn(),
    logEventMock: vi.fn(),
}));

vi.mock("@/env", () => ({ env: { CRON_SECRET: SECRET } }));
vi.mock("@/(shared)/repositories/board.repository", () => ({
    boardRepository: {
        listWithCycleScheduleOn: () => Promise.resolve([]),
        listByIds: () => Promise.resolve([{ id: "b1" }, { id: "b2" }]),
        claimClock: () => Promise.resolve(true),
    },
}));
vi.mock("@/(shared)/repositories/run.repository", () => ({
    runRepository: {
        listBoardIdsWithActiveRuns: () => Promise.resolve(["b1", "b2"]),
    },
}));
vi.mock("@/(shared)/lib/orchestrator/orchestrator", () => ({
    tick: (...args: unknown[]) => tickMock(...args),
    liveRunsOf: () => Promise.resolve([]),
}));
vi.mock("@/(shared)/lib/orchestrator/release", () => ({
    processReleaseQueue: vi.fn(),
}));
vi.mock("@/(shared)/lib/orchestrator/cycle-schedule", () => ({
    runDueCycleSchedule: () => Promise.resolve(null),
}));
vi.mock("@/(shared)/lib/pull-request/pull-request-sync", () => ({
    reconcilePullRequests: () => Promise.resolve([]),
}));
vi.mock("@/(shared)/lib/pull-request/pull-request-conflict", () => ({
    resolveConflictsAutomatically: vi.fn(),
}));
vi.mock("@/(shared)/lib/pull-request/pull-request-checks", () => ({
    fixChecksAutomatically: vi.fn(),
}));
vi.mock("@repo/shared/utils/helpers/log", () => ({
    logEvent: (...args: unknown[]) => logEventMock(...args),
}));

const { GET } = await import("@/app/(routes)/cron/cycle-schedules/route");

describe("GET /cron/cycle-schedules with a board whose clock fails", () => {
    it("moves the boards after it and logs only the name of the error", async () => {
        tickMock.mockRejectedValueOnce(new Error("documents/board/b1"));
        tickMock.mockResolvedValue([]);

        const response = await GET(
            new Request("http://localhost/cron/cycle-schedules", {
                headers: { authorization: `Bearer ${SECRET}` },
            }) as unknown as NextRequest
        );

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(tickMock.mock.calls.map(([board]) => board.id)).toEqual([
            "b1",
            "b2",
        ]);
        expect(logEventMock).toHaveBeenCalledWith(
            "orchestrator",
            "tick_failed",
            { boardId: "b1", name: "Error" }
        );
    });
});
