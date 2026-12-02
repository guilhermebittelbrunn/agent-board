import { type BoardRole, canManageMembers } from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { encodeCursor } from "@/(shared)/lib/pagination";
import { PaginationCursorError } from "@/(shared)/repositories/base.repository";

const { access, listByBoardMock } = vi.hoisted(() => ({
    access: { role: "owner" as string },
    listByBoardMock: vi.fn(),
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
                capability !== "manageMembers" ||
                !canManageMembers(access.role as BoardRole)
            ) {
                return Response.json(
                    { error: { code: "BOARD_ROLE_INSUFFICIENT" } },
                    { status: HTTP_STATUS.FORBIDDEN }
                );
            }
            return handler(req, {
                params: await ctx.params,
                board: { id: BOARD_ID },
            });
        },
}));
vi.mock("@/(shared)/repositories/board-activity.repository", () => ({
    boardActivityRepository: {
        listByBoard: (...args: unknown[]) => listByBoardMock(...args),
    },
}));

const route = await import("@/app/(routes)/boards/[id]/activity/route");

const get = (query = "") =>
    new Request(`http://localhost/boards/${BOARD_ID}/activity${query}`, {
        method: "GET",
    }) as unknown as NextRequest;
const params = () => ({ params: Promise.resolve({ id: BOARD_ID }) });

const entry = (id: string) => ({
    id,
    boardId: BOARD_ID,
    actor: { userId: "u1", login: "octo" },
    detail: { kind: "credential_save", stageKey: "dev" },
    createdAt: "2026-12-02T15:40:00.000Z",
});

beforeEach(() => {
    access.role = "owner";
    listByBoardMock.mockReset();
    listByBoardMock.mockResolvedValue({ items: [], nextCursorId: null });
});

describe("GET /boards/[id]/activity", () => {
    it("lists the board's page and encodes the next cursor", async () => {
        listByBoardMock.mockResolvedValue({
            items: [entry("a2"), entry("a1")],
            nextCursorId: "a1",
        });

        const response = await route.GET(get("?limit=2"), params());
        const body = await response.json();

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(listByBoardMock).toHaveBeenCalledWith(
            BOARD_ID,
            expect.objectContaining({ limit: 2 })
        );
        expect(body.data.items).toHaveLength(2);
        expect(body.data.nextCursor).toBe(encodeCursor("a1"));
    });

    it("answers a null cursor on the last page", async () => {
        const response = await route.GET(get(), params());

        expect((await response.json()).data.nextCursor).toBeNull();
    });

    it.each(["owner", "maintainer"])("lets the %s read", async (role) => {
        access.role = role;

        const response = await route.GET(get(), params());

        expect(response.status).toBe(HTTP_STATUS.OK);
    });

    it.each(["operator", "viewer"])(
        "refuses the %s with BOARD_ROLE_INSUFFICIENT",
        async (role) => {
            access.role = role;

            const response = await route.GET(get(), params());

            expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
            expect((await response.json()).error.code).toBe(
                "BOARD_ROLE_INSUFFICIENT"
            );
            expect(listByBoardMock).not.toHaveBeenCalled();
        }
    );

    it("answers 400 PAGINATION_CURSOR_INVALID for a malformed cursor", async () => {
        const response = await route.GET(get("?cursor=%%%"), params());

        expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
        expect((await response.json()).error.code).toBe(
            "PAGINATION_CURSOR_INVALID"
        );
    });

    it("answers 400 PAGINATION_CURSOR_INVALID when the anchor document is gone", async () => {
        listByBoardMock.mockRejectedValue(new PaginationCursorError("gone"));

        const response = await route.GET(
            get(`?cursor=${encodeCursor("gone")}`),
            params()
        );

        expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
        expect((await response.json()).error.code).toBe(
            "PAGINATION_CURSOR_INVALID"
        );
    });

    it("answers 503 PAGINATION_INDEX_MISSING when the index is not published", async () => {
        listByBoardMock.mockRejectedValue(
            Object.assign(
                new Error("9 FAILED_PRECONDITION: requires an index"),
                {
                    code: 9,
                }
            )
        );

        const response = await route.GET(get(), params());

        expect(response.status).toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
        expect((await response.json()).error.code).toBe(
            "PAGINATION_INDEX_MISSING"
        );
    });

    it("answers 400 VALIDATION_FAILED for a limit that is not an integer", async () => {
        const response = await route.GET(get("?limit=abc"), params());

        expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
        expect((await response.json()).error.code).toBe("VALIDATION_FAILED");
    });
});
