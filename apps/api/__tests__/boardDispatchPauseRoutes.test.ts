import { type BoardRole, canPauseDispatches } from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { recordBoardActivityMock, pauseMock, resumeMock, access } = vi.hoisted(
    () => ({
        recordBoardActivityMock: vi.fn(),
        pauseMock: vi.fn(),
        resumeMock: vi.fn(),
        access: { role: "operator" as string },
    })
);

vi.mock("@/(shared)/lib/activity-log", () => ({
    recordBoardActivity: (...args: unknown[]) =>
        recordBoardActivityMock(...args),
}));

const BOARD_ID = "b1";

vi.mock("@/app/(guards)/board", () => ({
    requireBoardApi:
        (
            capability: string,
            handler: (req: NextRequest, ctx: unknown) => Promise<Response>
        ) =>
        async (req: NextRequest, ctx: { params: Promise<unknown> }) => {
            if (
                capability !== "pauseDispatches" ||
                !canPauseDispatches(access.role as BoardRole)
            ) {
                return Response.json(
                    { error: { code: "BOARD_ROLE_INSUFFICIENT" } },
                    { status: HTTP_STATUS.FORBIDDEN }
                );
            }
            return handler(req, {
                params: await ctx.params,
                board: { id: BOARD_ID },
                boardSync: null,
                profile: { id: "u1" },
                member: { login: "octo" },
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
vi.mock("@/(shared)/lib/orchestrator/dispatch-pause", () => ({
    pauseDispatches: (...args: unknown[]) => pauseMock(...args),
    resumeDispatches: (...args: unknown[]) => resumeMock(...args),
}));

const pauseRoute = await import("@/app/(routes)/boards/[id]/pause/route");
const resumeRoute = await import("@/app/(routes)/boards/[id]/resume/route");

const post = (body?: string) =>
    new Request("http://localhost/x", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
    }) as unknown as NextRequest;

const params = () => ({ params: Promise.resolve({ id: BOARD_ID }) });
const boardRecord = { id: BOARD_ID };

beforeEach(() => {
    access.role = "operator";
    recordBoardActivityMock.mockReset();
    pauseMock.mockReset();
    resumeMock.mockReset();
    pauseMock.mockResolvedValue({
        ok: true,
        board: boardRecord,
        changed: true,
        stoppedRuns: 0,
    });
    resumeMock.mockResolvedValue({
        ok: true,
        board: boardRecord,
        changed: true,
    });
});

describe("POST /boards/[id]/pause", () => {
    it("refuses a viewer before touching the board", async () => {
        access.role = "viewer";

        const response = await pauseRoute.POST(
            post(JSON.stringify({ stopRuns: false })),
            params()
        );

        expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
        expect(await response.json()).toEqual({
            error: { code: "BOARD_ROLE_INSUFFICIENT" },
        });
        expect(pauseMock).not.toHaveBeenCalled();
    });

    it.each([
        ["no body", undefined],
        ["invalid json", "{"],
        ["a missing stopRuns", JSON.stringify({})],
        ["a non boolean stopRuns", JSON.stringify({ stopRuns: "yes" })],
        ["an extra key", JSON.stringify({ stopRuns: true, by: "x" })],
    ])("answers 400 for %s and pauses nothing", async (_label, body) => {
        const response = await pauseRoute.POST(post(body), params());

        expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
        expect(await response.json()).toEqual({
            error: { code: "VALIDATION_FAILED" },
        });
        expect(pauseMock).not.toHaveBeenCalled();
    });

    it("takes who paused from the session and records the pause", async () => {
        const response = await pauseRoute.POST(
            post(JSON.stringify({ stopRuns: true })),
            params()
        );

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(pauseMock).toHaveBeenCalledWith({
            board: { id: BOARD_ID },
            by: { userId: "u1", login: "octo" },
            stopRuns: true,
        });
        expect(recordBoardActivityMock).toHaveBeenCalledWith(
            expect.objectContaining({ boardId: BOARD_ID }),
            { kind: "dispatch_pause", stoppedRuns: 0 }
        );
    });

    it("answers 200 and records nothing when the board was paused and nothing was stopped", async () => {
        pauseMock.mockResolvedValue({
            ok: true,
            board: boardRecord,
            changed: false,
            stoppedRuns: 0,
        });

        const response = await pauseRoute.POST(
            post(JSON.stringify({ stopRuns: false })),
            params()
        );

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(recordBoardActivityMock).not.toHaveBeenCalled();
    });

    it("records a repeated pause that stopped runs", async () => {
        pauseMock.mockResolvedValue({
            ok: true,
            board: boardRecord,
            changed: false,
            stoppedRuns: 2,
        });

        await pauseRoute.POST(
            post(JSON.stringify({ stopRuns: true })),
            params()
        );

        expect(recordBoardActivityMock).toHaveBeenCalledWith(
            expect.anything(),
            { kind: "dispatch_pause", stoppedRuns: 2 }
        );
    });

    it("turns a refusal into its status", async () => {
        pauseMock.mockResolvedValue({
            ok: false,
            code: "BOARD_NOT_FOUND",
            status: HTTP_STATUS.NOT_FOUND,
        });

        const response = await pauseRoute.POST(
            post(JSON.stringify({ stopRuns: false })),
            params()
        );

        expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
        expect(await response.json()).toEqual({
            error: { code: "BOARD_NOT_FOUND" },
        });
        expect(recordBoardActivityMock).not.toHaveBeenCalled();
    });
});

describe("POST /boards/[id]/resume", () => {
    it("refuses a viewer", async () => {
        access.role = "viewer";

        const response = await resumeRoute.POST(post(), params());

        expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
        expect(resumeMock).not.toHaveBeenCalled();
    });

    it("resumes and records the resume", async () => {
        const response = await resumeRoute.POST(post(), params());

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(resumeMock).toHaveBeenCalledWith({ board: { id: BOARD_ID } });
        expect(recordBoardActivityMock).toHaveBeenCalledWith(
            expect.objectContaining({ boardId: BOARD_ID }),
            { kind: "dispatch_resume" }
        );
    });

    it("answers 200 and records nothing when the board was not paused", async () => {
        resumeMock.mockResolvedValue({
            ok: true,
            board: boardRecord,
            changed: false,
        });

        const response = await resumeRoute.POST(post(), params());

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(recordBoardActivityMock).not.toHaveBeenCalled();
    });

    it("turns a refusal into its status", async () => {
        resumeMock.mockResolvedValue({
            ok: false,
            code: "BOARD_NOT_FOUND",
            status: HTTP_STATUS.NOT_FOUND,
        });

        const response = await resumeRoute.POST(post(), params());

        expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
    });
});
