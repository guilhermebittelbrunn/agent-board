import {
    type BoardRole,
    canConfigureBoard,
    canPrioritizeCards,
    canTriggerStages,
    canViewBoard,
} from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DiscoveryRecord } from "@/(shared)/mappers/discovery.mapper";

const { recordCardActionMock, recordBoardActivityMock } = vi.hoisted(() => ({
    recordCardActionMock: vi.fn(),
    recordBoardActivityMock: vi.fn(),
}));

vi.mock("@/(shared)/lib/activity-log", () => ({
    recordCardAction: (...args: unknown[]) => recordCardActionMock(...args),
    recordBoardActivity: (...args: unknown[]) =>
        recordBoardActivityMock(...args),
}));

const {
    access,
    boardState,
    executorChoiceMock,
    startMock,
    pumpMock,
    listMock,
    findInBoardMock,
    findByIdMock,
    updateSettingsMock,
} = vi.hoisted(() => ({
    access: { role: "operator" as string },
    boardState: { webSearch: true },
    executorChoiceMock: vi.fn(),
    startMock: vi.fn(),
    pumpMock: vi.fn(),
    listMock: vi.fn(),
    findInBoardMock: vi.fn(),
    findByIdMock: vi.fn(),
    updateSettingsMock: vi.fn(),
}));

const BOARD_ID = "b1";
const AT = "2026-11-30T12:00:00.000Z";

const checks: Record<string, (role: BoardRole | null) => boolean> = {
    view: canViewBoard,
    trigger: canTriggerStages,
    prioritize: canPrioritizeCards,
    configure: canConfigureBoard,
};

vi.mock("@/app/(guards)/board", () => ({
    requireBoardApi:
        (
            capability: string,
            handler: (req: NextRequest, ctx: unknown) => Promise<Response>
        ) =>
        async (req: NextRequest, ctx: { params: Promise<unknown> }) => {
            if (!checks[capability]?.(access.role as BoardRole)) {
                return Response.json(
                    { error: { code: "BOARD_ROLE_INSUFFICIENT" } },
                    { status: 403 }
                );
            }
            return handler(req, {
                params: await ctx.params,
                board: {
                    id: BOARD_ID,
                    config: { specAuthoring: { runners: ["local"] } },
                    discoverySettings: { webSearch: boardState.webSearch },
                },
                boardSync: null,
                profile: { id: "u1" },
                member: { login: "octo" },
                access: {},
            });
        },
}));

vi.mock("@/(shared)/lib/orchestrator/tick-safely", () => ({
    tickSafely: () => Promise.resolve(),
}));
vi.mock("@/(shared)/lib/orchestrator/orchestrator", () => ({
    pumpBoard: (...args: unknown[]) => pumpMock(...args),
}));
vi.mock("@/(shared)/lib/orchestrator/executor-choice", () => ({
    chooseExecutorFor: (...args: unknown[]) => executorChoiceMock(...args),
    resolveExecutorFor: () => Promise.resolve("local"),
}));
vi.mock("@/(shared)/lib/discovery/discovery-start", () => ({
    startDiscovery: (...args: unknown[]) => startMock(...args),
}));
vi.mock("@/(shared)/lib/board-view", () => ({
    toBoardView: (board: unknown) => board,
}));
vi.mock("@/(shared)/repositories/discovery.repository", () => ({
    discoveryRepository: {
        listByBoard: (...args: unknown[]) => listMock(...args),
        findInBoard: (...args: unknown[]) => findInBoardMock(...args),
        findById: (...args: unknown[]) => findByIdMock(...args),
    },
}));
vi.mock("@/(shared)/repositories/board.repository", () => ({
    boardRepository: {
        updateDiscoverySettings: (...args: unknown[]) =>
            updateSettingsMock(...args),
    },
}));

const listRoute = await import("@/app/(routes)/boards/[id]/discoveries/route");
const detailRoute = await import(
    "@/app/(routes)/boards/[id]/discoveries/[discoveryId]/route"
);
const settingsRoute = await import(
    "@/app/(routes)/boards/[id]/discovery-settings/route"
);

const record = (overrides: Partial<DiscoveryRecord> = {}): DiscoveryRecord => ({
    id: "d1",
    boardId: BOARD_ID,
    status: "queued",
    endReason: null,
    sources: ["code"],
    focus: "balanced",
    context: "",
    count: 5,
    requestedExecutor: "auto",
    requestedBy: { userId: "u1", login: "octo" },
    runId: "r1",
    activeRunId: "r1",
    summary: null,
    proposals: [
        {
            id: "p1",
            slug: "a",
            title: "A",
            summary: "s",
            specMarkdown: "# hidden",
            value: "high",
            effort: "small",
            dependsOn: [],
            evidence: [],
            status: "pending",
            discardReason: null,
            decidedBy: null,
            decidedAt: null,
            cardSlug: null,
            proposedAt: AT,
        },
    ],
    createdAt: AT,
    startedAt: null,
    finishedAt: null,
    updatedAt: AT,
    deletedAt: null,
    ...overrides,
});

const request = (body?: unknown) =>
    new Request("http://localhost/boards/b1/discoveries", {
        method: body === undefined ? "GET" : "POST",
        headers: { "content-type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
    }) as unknown as NextRequest;

const params = <T extends Record<string, string> = Record<string, never>>(
    extra?: T
) => ({
    params: Promise.resolve({ id: BOARD_ID, ...(extra ?? ({} as T)) }),
});

const VALID = { sources: ["code", "backlog"], focus: "product", count: 5 };

beforeEach(() => {
    access.role = "operator";
    boardState.webSearch = true;
    for (const mock of [
        executorChoiceMock,
        startMock,
        pumpMock,
        listMock,
        findInBoardMock,
        findByIdMock,
        updateSettingsMock,
        recordBoardActivityMock,
    ]) {
        mock.mockReset();
    }
    executorChoiceMock.mockResolvedValue({ ok: true, executor: "local" });
    startMock.mockResolvedValue({ ok: true, discovery: record() });
    findByIdMock.mockResolvedValue(record());
});

describe("POST /boards/[id]/discoveries", () => {
    it("queues the discovery on the person's runner and answers 201 without the spec bodies", async () => {
        const response = await listRoute.POST(request(VALID), params());

        expect(response.status).toBe(HTTP_STATUS.CREATED);
        const body = await response.json();
        expect(body.data).toMatchObject({
            id: "d1",
            status: "queued",
            counts: { proposals: 1, pending: 1 },
            requestedByLogin: "octo",
        });
        expect(startMock).toHaveBeenCalledWith(
            expect.objectContaining({
                params: { ...VALID, context: "", requestedExecutor: "auto" },
                by: { userId: "u1", login: "octo" },
            })
        );
        expect(pumpMock).toHaveBeenCalledTimes(1);
    });

    it("asks for the spec stage executor the person chose and stores the choice", async () => {
        const response = await listRoute.POST(
            request({ ...VALID, requestedExecutor: "cloud" }),
            params()
        );

        expect(response.status).toBe(HTTP_STATUS.CREATED);
        expect(executorChoiceMock).toHaveBeenCalledWith(
            "u1",
            expect.any(Date),
            expect.anything(),
            {
                boardId: expect.any(String),
                stageKey: "spec",
                requested: "cloud",
            }
        );
        expect(startMock).toHaveBeenCalledWith(
            expect.objectContaining({
                params: expect.objectContaining({ requestedExecutor: "cloud" }),
            })
        );
    });

    it("answers 409 RUN_EXECUTOR_CHOICE_UNAVAILABLE and creates nothing when the choice does not serve", async () => {
        executorChoiceMock.mockResolvedValue({
            ok: false,
            refusal: "choice_unavailable",
        });

        const response = await listRoute.POST(
            request({ ...VALID, requestedExecutor: "local" }),
            params()
        );

        expect(response.status).toBe(HTTP_STATUS.CONFLICT);
        expect((await response.json()).error.code).toBe(
            "RUN_EXECUTOR_CHOICE_UNAVAILABLE"
        );
        expect(startMock).not.toHaveBeenCalled();
    });

    it("refuses web in the sources when the board turned web search off", async () => {
        boardState.webSearch = false;

        const response = await listRoute.POST(
            request({ ...VALID, sources: ["code", "web"] }),
            params()
        );

        expect(response.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
        expect((await response.json()).error.code).toBe(
            "DISCOVERY_WEB_SEARCH_DISABLED"
        );
        expect(startMock).not.toHaveBeenCalled();
    });

    it("creates nothing when the person has no executor", async () => {
        executorChoiceMock.mockResolvedValue({
            ok: false,
            refusal: "no_executor",
        });

        const response = await listRoute.POST(request(VALID), params());

        expect(response.status).toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
        expect((await response.json()).error.code).toBe(
            "RUN_EXECUTOR_UNAVAILABLE"
        );
        expect(startMock).not.toHaveBeenCalled();
    });

    it("tells apart a stage the person's credentials do not serve", async () => {
        executorChoiceMock.mockResolvedValue({
            ok: false,
            refusal: "stage_not_served",
        });

        const response = await listRoute.POST(request(VALID), params());

        expect(response.status).toBe(HTTP_STATUS.CONFLICT);
        expect((await response.json()).error.code).toBe(
            "RUN_NO_CREDENTIAL_FOR_STAGE"
        );
    });

    it("answers 409 while another discovery is queued or running", async () => {
        startMock.mockResolvedValue({
            ok: false,
            code: "DISCOVERY_ALREADY_RUNNING",
            status: 409,
        });

        const response = await listRoute.POST(request(VALID), params());

        expect(response.status).toBe(HTTP_STATUS.CONFLICT);
        expect((await response.json()).error.code).toBe(
            "DISCOVERY_ALREADY_RUNNING"
        );
        expect(pumpMock).not.toHaveBeenCalled();
    });

    it("refuses a body outside the schema", async () => {
        for (const body of [
            { ...VALID, sources: [] },
            { ...VALID, count: 4 },
            { ...VALID, focus: "other" },
        ]) {
            const response = await listRoute.POST(request(body), params());
            expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
        }
    });

    it("refuses a viewer", async () => {
        access.role = "viewer";

        const response = await listRoute.POST(request(VALID), params());

        expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
        expect(startMock).not.toHaveBeenCalled();
    });
});

describe("GET /boards/[id]/discoveries", () => {
    it("lists the board's discoveries for a viewer", async () => {
        access.role = "viewer";
        listMock.mockResolvedValue([record(), record({ id: "d0" })]);

        const response = await listRoute.GET(request(), params());

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(
            (await response.json()).data.map((item: { id: string }) => item.id)
        ).toEqual(["d1", "d0"]);
        expect(listMock).toHaveBeenCalledWith(BOARD_ID);
    });
});

describe("GET /boards/[id]/discoveries/[discoveryId]", () => {
    it("answers the detail with the proposals", async () => {
        findInBoardMock.mockResolvedValue(record());

        const response = await detailRoute.GET(
            request(),
            params({ discoveryId: "d1" })
        );

        const body = await response.json();
        expect(body.data.proposals).toHaveLength(1);
        expect(JSON.stringify(body)).not.toContain("hidden");
    });

    it("answers 404 for a discovery of another board", async () => {
        findInBoardMock.mockResolvedValue(null);

        const response = await detailRoute.GET(
            request(),
            params({ discoveryId: "elsewhere" })
        );

        expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
        expect((await response.json()).error.code).toBe("DISCOVERY_NOT_FOUND");
        expect(findInBoardMock).toHaveBeenCalledWith(BOARD_ID, "elsewhere");
    });
});

describe("PATCH /boards/[id]/discovery-settings", () => {
    const patch = (body: unknown) =>
        new Request("http://localhost/x", {
            method: "PATCH",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(body),
        }) as unknown as NextRequest;

    it("lets the owner turn web search off", async () => {
        access.role = "owner";
        updateSettingsMock.mockResolvedValue({
            id: BOARD_ID,
            discoverySettings: { webSearch: false },
        });

        const response = await settingsRoute.PATCH(
            patch({ webSearch: false }),
            params()
        );

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(updateSettingsMock).toHaveBeenCalledWith(BOARD_ID, {
            webSearch: false,
        });
        expect((await response.json()).data.discoverySettings).toEqual({
            webSearch: false,
        });
        expect(recordBoardActivityMock).toHaveBeenCalledWith(
            expect.objectContaining({ boardId: BOARD_ID }),
            {
                kind: "discovery_settings",
                webSearch: { before: true, after: false },
            }
        );
    });

    it("records nothing when the value did not change", async () => {
        access.role = "owner";
        updateSettingsMock.mockResolvedValue({
            id: BOARD_ID,
            discoverySettings: { webSearch: true },
        });

        await settingsRoute.PATCH(patch({ webSearch: true }), params());

        expect(recordBoardActivityMock).not.toHaveBeenCalled();
    });

    it("refuses a role below owner", async () => {
        access.role = "operator";

        const response = await settingsRoute.PATCH(
            patch({ webSearch: false }),
            params()
        );

        expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
        expect(updateSettingsMock).not.toHaveBeenCalled();
        expect(recordBoardActivityMock).not.toHaveBeenCalled();
    });

    it("refuses a body that is not a boolean", async () => {
        access.role = "owner";

        const response = await settingsRoute.PATCH(
            patch({ webSearch: "no" }),
            params()
        );

        expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
    });
});
