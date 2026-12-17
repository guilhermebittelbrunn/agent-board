/** biome-ignore-all lint/style/noMagicNumbers: days and counts of the schedule are the fixtures of these cases; naming each one would hide what the case proves. */
import { type BoardRole, canEditCycleSchedule } from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { access, boardState, saveMock, recordBoardActivityMock } = vi.hoisted(
    () => ({
        access: { role: "maintainer" as string },
        boardState: { cycleSchedule: null as { enabled: boolean } | null },
        saveMock: vi.fn(),
        recordBoardActivityMock: vi.fn(),
    })
);

const BOARD_ID = "b1";

vi.mock("@/(shared)/lib/activity-log", () => ({
    recordBoardActivity: (...args: unknown[]) =>
        recordBoardActivityMock(...args),
}));
vi.mock("@/app/(guards)/board", () => ({
    requireBoardApi:
        (
            capability: string,
            handler: (req: NextRequest, ctx: unknown) => Promise<Response>
        ) =>
        async (req: NextRequest, ctx: { params: Promise<unknown> }) => {
            if (
                capability !== "editCycleSchedule" ||
                !canEditCycleSchedule(access.role as BoardRole)
            ) {
                return Response.json(
                    { error: { code: "BOARD_ROLE_INSUFFICIENT" } },
                    { status: HTTP_STATUS.FORBIDDEN }
                );
            }
            return handler(req, {
                params: await ctx.params,
                board: {
                    id: BOARD_ID,
                    cycleSchedule: boardState.cycleSchedule,
                },
                profile: { id: "u1", github: { id: "7" } },
                member: { login: "octo", githubId: "7" },
                access: {},
            });
        },
}));
vi.mock("@/(shared)/lib/orchestrator/executor-choice", () => ({
    resolveExecutorFor: () => Promise.resolve("local"),
}));
vi.mock("@/(shared)/lib/board-view", () => ({
    toBoardView: (board: unknown) => board,
}));
vi.mock("@/(shared)/repositories/board.repository", () => ({
    boardRepository: {
        saveCycleSchedule: (...args: unknown[]) => saveMock(...args),
    },
}));

const route = await import("@/app/(routes)/boards/[id]/cycle-schedule/route");

const valid = {
    enabled: true,
    time: "22:00",
    days: [1, 2, 3, 4, 5],
    specCount: 3,
    timeZone: "America/Sao_Paulo",
    options: { until: "pull_request", concurrency: 1, onFailure: "skip" },
};

const put = (body: unknown) =>
    new Request("http://localhost/x", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
    }) as unknown as NextRequest;

const params = () => ({ params: Promise.resolve({ id: BOARD_ID }) });

beforeEach(() => {
    access.role = "maintainer";
    boardState.cycleSchedule = null;
    saveMock.mockReset();
    saveMock.mockResolvedValue({ id: BOARD_ID });
    recordBoardActivityMock.mockReset();
});

describe("PUT /boards/[id]/cycle-schedule", () => {
    it("saves the schedule with the saver as owner and answers the board", async () => {
        const response = await route.PUT(put(valid), params());

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(await response.json()).toEqual({ data: { id: BOARD_ID } });
        expect(saveMock).toHaveBeenCalledWith(
            BOARD_ID,
            valid,
            { userId: "u1", login: "octo", githubId: "7" },
            expect.any(Date)
        );
    });

    it("answers 400 and writes nothing for a body outside the schema", async () => {
        const response = await route.PUT(
            put({ ...valid, specCount: 11 }),
            params()
        );

        expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
        expect(await response.json()).toEqual({
            error: { code: "VALIDATION_FAILED" },
        });
        expect(saveMock).not.toHaveBeenCalled();
    });

    it("answers 404 when the repository finds no board", async () => {
        saveMock.mockResolvedValue(null);

        const response = await route.PUT(put(valid), params());

        expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
    });

    it("answers 403 to an operator", async () => {
        access.role = "operator";

        const response = await route.PUT(put(valid), params());

        expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
        expect(saveMock).not.toHaveBeenCalled();
    });

    it("records an activity only when the schedule is turned on or off", async () => {
        await route.PUT(put(valid), params());
        expect(recordBoardActivityMock).toHaveBeenCalledWith(
            expect.anything(),
            { kind: "cycle_schedule", enabled: true }
        );

        recordBoardActivityMock.mockReset();
        boardState.cycleSchedule = { enabled: true };
        await route.PUT(put({ ...valid, time: "21:00" }), params());
        expect(recordBoardActivityMock).not.toHaveBeenCalled();

        await route.PUT(put({ ...valid, enabled: false }), params());
        expect(recordBoardActivityMock).toHaveBeenCalledWith(
            expect.anything(),
            { kind: "cycle_schedule", enabled: false }
        );
    });
});
