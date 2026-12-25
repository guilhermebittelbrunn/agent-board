/** biome-ignore-all lint/style/noMagicNumbers: secret lengths and board counts are the fixtures of these cases. */
import { FIRESTORE_QUOTA_EXCEEDED } from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { firestoreQuotaError } from "./firestoreFixtures";

const {
    envState,
    listMock,
    runMock,
    liveBoardIdsMock,
    listByIdsMock,
    tickMock,
} = vi.hoisted(() => ({
    envState: { CRON_SECRET: undefined as string | undefined },
    listMock: vi.fn(),
    runMock: vi.fn(),
    liveBoardIdsMock: vi.fn(),
    listByIdsMock: vi.fn(),
    tickMock: vi.fn(),
}));

const SECRET = "s".repeat(32);

vi.mock("@/env", () => ({ env: envState }));
vi.mock("@/(shared)/repositories/board.repository", () => ({
    boardRepository: {
        listWithCycleScheduleOn: (...args: unknown[]) => listMock(...args),
        listByIds: (...args: unknown[]) => listByIdsMock(...args),
    },
}));
vi.mock("@/(shared)/repositories/run.repository", () => ({
    runRepository: {
        listBoardIdsWithActiveRuns: () => liveBoardIdsMock(),
    },
}));
vi.mock("@/(shared)/lib/orchestrator/tick-safely", () => ({
    tickSafely: (...args: unknown[]) => tickMock(...args),
}));
vi.mock("@/(shared)/lib/orchestrator/cycle-schedule", () => ({
    runDueCycleSchedule: (...args: unknown[]) => runMock(...args),
}));
vi.mock("@repo/shared/utils/helpers/log", () => ({ logEvent: vi.fn() }));

const route = await import("@/app/(routes)/cron/cycle-schedules/route");

const get = (authorization?: string) =>
    new Request("http://localhost/cron/cycle-schedules", {
        headers: authorization ? { authorization } : {},
    }) as unknown as NextRequest;

beforeEach(() => {
    envState.CRON_SECRET = SECRET;
    listMock.mockReset();
    listMock.mockResolvedValue([{ id: "b1" }, { id: "b2" }]);
    runMock.mockReset();
    runMock.mockResolvedValue(null);
    liveBoardIdsMock.mockReset();
    liveBoardIdsMock.mockResolvedValue([]);
    listByIdsMock.mockReset();
    listByIdsMock.mockResolvedValue([]);
    tickMock.mockReset();
});

describe("GET /cron/cycle-schedules", () => {
    it("answers 503 without a configured secret", async () => {
        envState.CRON_SECRET = undefined;

        const response = await route.GET(get(`Bearer ${SECRET}`));

        expect(response.status).toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
        expect(await response.json()).toEqual({
            error: { code: "CRON_NOT_CONFIGURED" },
        });
        expect(listMock).not.toHaveBeenCalled();
    });

    it.each([
        ["no header", undefined],
        ["a wrong secret", `Bearer ${"x".repeat(32)}`],
        ["a header of another length", "Bearer short"],
        ["the secret without the scheme", SECRET],
    ])("answers 401 with %s", async (_label, header) => {
        const response = await route.GET(get(header));

        expect(response.status).toBe(HTTP_STATUS.UNAUTHORIZED);
        expect(await response.json()).toEqual({
            error: { code: "CRON_UNAUTHORIZED" },
        });
        expect(listMock).not.toHaveBeenCalled();
    });

    it("answers counts only", async () => {
        runMock.mockResolvedValueOnce("started");

        const response = await route.GET(get(`Bearer ${SECRET}`));

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(await response.json()).toEqual({
            data: { boards: 2, fired: 1, moved: 0 },
        });
    });

    it("keeps going when one board throws", async () => {
        runMock.mockRejectedValueOnce(new Error("boom"));
        runMock.mockResolvedValueOnce("queued");

        const response = await route.GET(get(`Bearer ${SECRET}`));

        expect(await response.json()).toEqual({
            data: { boards: 2, fired: 1, moved: 0 },
        });
    });

    it("answers the quota response instead of looping over boards when Firestore runs out", async () => {
        runMock.mockRejectedValue(firestoreQuotaError());

        const response = await route.GET(get(`Bearer ${SECRET}`));

        expect(response.status).toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
        expect(await response.json()).toEqual({
            error: { code: FIRESTORE_QUOTA_EXCEEDED },
        });
        expect(runMock).toHaveBeenCalledTimes(1);
    });

    it("moves the board of every live run, after the schedules and with unread counters", async () => {
        liveBoardIdsMock.mockResolvedValue(["b3", "b4"]);
        listByIdsMock.mockResolvedValue([{ id: "b3" }, { id: "b4" }]);
        runMock.mockRejectedValueOnce(new Error("boom"));

        const response = await route.GET(get(`Bearer ${SECRET}`));

        expect(await response.json()).toEqual({
            data: { boards: 2, fired: 0, moved: 2 },
        });
        expect(listByIdsMock).toHaveBeenCalledWith(["b3", "b4"]);
        expect(tickMock.mock.calls).toEqual(
            ["b3", "b4"].map((id) => [
                { id },
                {
                    revision: null,
                    activeRunCount: null,
                    pullRequestCheckedAt: null,
                    clockMovedAt: null,
                    releaseQueue: null,
                },
            ])
        );
        expect(runMock.mock.invocationCallOrder[1]).toBeLessThan(
            tickMock.mock.invocationCallOrder[0] as number
        );
    });

    it("answers the quota response when the sweep runs out", async () => {
        liveBoardIdsMock.mockRejectedValue(firestoreQuotaError());

        const response = await route.GET(get(`Bearer ${SECRET}`));

        expect(response.status).toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
    });
});
