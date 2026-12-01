import {
    type BoardFlowSettings,
    type BoardRole,
    canConfigureBoard,
} from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { access, boardState, updateFlowMock } = vi.hoisted(() => ({
    access: { role: "owner" as string },
    boardState: {
        flowSettings: {
            maxStageRetries: { value: 0, source: "board", yml: 2 },
            autoResolveConflicts: { value: true, source: "yml", yml: true },
        } as BoardFlowSettings,
    },
    updateFlowMock: vi.fn(),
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
                capability !== "configure" ||
                !canConfigureBoard(access.role as BoardRole)
            ) {
                return Response.json(
                    { error: { code: "BOARD_ROLE_INSUFFICIENT" } },
                    { status: HTTP_STATUS.FORBIDDEN }
                );
            }
            return handler(req, {
                params: await ctx.params,
                board: { id: BOARD_ID, flowSettings: boardState.flowSettings },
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
vi.mock("@/(shared)/repositories/board.repository", () => ({
    boardRepository: {
        updateFlowSettings: (...args: unknown[]) => updateFlowMock(...args),
    },
}));

const route = await import("@/app/(routes)/boards/[id]/flow-settings/route");

const patch = (body: unknown) =>
    new Request("http://localhost/x", {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
    }) as unknown as NextRequest;

const params = () => ({ params: Promise.resolve({ id: BOARD_ID }) });

beforeEach(() => {
    access.role = "owner";
    updateFlowMock.mockReset();
    updateFlowMock.mockResolvedValue({ id: BOARD_ID });
});

describe("PATCH /boards/[id]/flow-settings", () => {
    it("stores the new value and keeps the override the request left out", async () => {
        const response = await route.PATCH(
            patch({ autoResolveConflicts: false }),
            params()
        );

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(updateFlowMock).toHaveBeenCalledWith(BOARD_ID, {
            maxStageRetries: 0,
            autoResolveConflicts: false,
        });
    });

    it("clears an override with null, so board.yml applies again", async () => {
        await route.PATCH(patch({ maxStageRetries: null }), params());

        expect(updateFlowMock).toHaveBeenCalledWith(BOARD_ID, {
            maxStageRetries: null,
            autoResolveConflicts: null,
        });
    });

    it.each([
        [{}],
        [{ maxStageRetries: 4 }],
        [{ maxStageRetries: 1.5 }],
        [{ autoResolveConflicts: "yes" }],
        [{ maxTurnsPerStage: 10 }],
    ])("refuses %j with VALIDATION_FAILED", async (body) => {
        const response = await route.PATCH(patch(body), params());

        expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
        expect((await response.json()).error.code).toBe("VALIDATION_FAILED");
        expect(updateFlowMock).not.toHaveBeenCalled();
    });

    it("refuses a role that cannot configure the board", async () => {
        access.role = "operator";

        const response = await route.PATCH(
            patch({ maxStageRetries: 1 }),
            params()
        );

        expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
        expect(updateFlowMock).not.toHaveBeenCalled();
    });

    it("answers 404 BOARD_NOT_FOUND when the board is gone", async () => {
        updateFlowMock.mockResolvedValue(null);

        const response = await route.PATCH(
            patch({ maxStageRetries: 1 }),
            params()
        );

        expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
        expect((await response.json()).error.code).toBe("BOARD_NOT_FOUND");
    });
});
