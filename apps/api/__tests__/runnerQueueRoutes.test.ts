/** biome-ignore-all lint/style/noMagicNumbers: ids, ranks and counts de fixture, sem significado fora do caso. */
import { RUNNER_QUEUE_MAX } from "@repo/kanban-contract";
import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NOW, runFixture, runnerFixture } from "./runnerFixtures";

const {
    resolveApiActorMock,
    findByReferenceIdMock,
    listQueueMock,
    reorderQueueMock,
    listByUserMock,
    listBoardsByIdsMock,
} = vi.hoisted(() => ({
    resolveApiActorMock: vi.fn(),
    findByReferenceIdMock: vi.fn(),
    listQueueMock: vi.fn(),
    reorderQueueMock: vi.fn(),
    listByUserMock: vi.fn(),
    listBoardsByIdsMock: vi.fn(),
}));

vi.mock("@/(shared)/lib/resolve-api-actor", () => ({
    resolveApiActor: (...args: unknown[]) => resolveApiActorMock(...args),
}));
vi.mock("@/(shared)/repositories/user.repository", () => ({
    userRepository: {
        findByReferenceId: (...args: unknown[]) =>
            findByReferenceIdMock(...args),
    },
}));
vi.mock("@/(shared)/repositories/board.repository", () => ({
    boardRepository: {
        listByIds: (...args: unknown[]) => listBoardsByIdsMock(...args),
    },
}));
vi.mock("@/(shared)/repositories/runner.repository", () => ({
    runnerRepository: {
        listQueue: (...args: unknown[]) => listQueueMock(...args),
        reorderQueue: (...args: unknown[]) => reorderQueueMock(...args),
        listByUser: (...args: unknown[]) => listByUserMock(...args),
    },
}));

const { GET, PUT } = await import("@/app/(routes)/runners/queue/route");

const request = (
    method: string,
    body?: unknown,
    signedIn = true
): NextRequest => {
    const text = JSON.stringify(body ?? {});
    return {
        method,
        url: "http://localhost:3002/runners/queue",
        headers: new Headers(signedIn ? { "x-test-actor": "uid-octo" } : {}),
        json: () => Promise.resolve(body ?? {}),
        text: () => Promise.resolve(text),
        body: new Response(text).body,
    } as unknown as NextRequest;
};

beforeEach(() => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    for (const mock of [
        resolveApiActorMock,
        findByReferenceIdMock,
        listQueueMock,
        reorderQueueMock,
        listByUserMock,
        listBoardsByIdsMock,
    ]) {
        mock.mockReset();
    }
    resolveApiActorMock.mockImplementation((req: NextRequest) => {
        const uid = req.headers.get("x-test-actor");
        return Promise.resolve(uid ? { uid } : null);
    });
    findByReferenceIdMock.mockResolvedValue({
        id: "p-octo",
        reference_id: "uid-octo",
        github: null,
    });
    listByUserMock.mockResolvedValue([runnerFixture()]);
    listBoardsByIdsMock.mockResolvedValue([{ id: "b1", name: "demo/app" }]);
    listQueueMock.mockResolvedValue({
        waiting: [runFixture({ id: "r1", boardId: "b1" })],
        held: [runFixture({ id: "r2", boardId: "b1", status: "queued" })],
    });
});

describe("GET /runners/queue", () => {
    it("answers 401 without a session", async () => {
        const response = await GET(request("GET", undefined, false));
        expect(response.status).toBe(401);
        expect(listQueueMock).not.toHaveBeenCalled();
    });

    it("splits what waits from what a column limit holds, scoped to the person", async () => {
        const response = await GET(request("GET"));
        const body = (await response.json()) as {
            data: {
                waiting: {
                    runId: string;
                    boardName: string | null;
                    status: string;
                }[];
                held: { runId: string; status: string }[];
            };
        };

        expect(listQueueMock).toHaveBeenCalledWith("p-octo");
        expect(body.data.waiting.map((item) => item.runId)).toEqual(["r1"]);
        expect(body.data.waiting[0]).toMatchObject({
            boardName: "demo/app",
            status: "waiting",
        });
        expect(body.data.held[0]).toMatchObject({
            runId: "r2",
            status: "held_by_wip",
        });
    });
});

describe("PUT /runners/queue", () => {
    it("answers 401 without a session", async () => {
        const response = await PUT(request("PUT", { runIds: ["r1"] }, false));
        expect(response.status).toBe(401);
        expect(reorderQueueMock).not.toHaveBeenCalled();
    });

    it("answers 400 for an empty or repeated list", async () => {
        expect((await PUT(request("PUT", { runIds: [] }))).status).toBe(400);
        expect(
            (await PUT(request("PUT", { runIds: ["r1", "r1"] }))).status
        ).toBe(400);
        expect(reorderQueueMock).not.toHaveBeenCalled();
    });

    it("answers 400 VALIDATION_FAILED above the ids the schema accepts", async () => {
        const runIds = Array.from(
            { length: RUNNER_QUEUE_MAX + 1 },
            (_, index) => `r${index}`
        );
        const response = await PUT(request("PUT", { runIds }));
        expect(response.status).toBe(400);
        expect(await response.json()).toMatchObject({
            error: { code: "VALIDATION_FAILED" },
        });
        expect(reorderQueueMock).not.toHaveBeenCalled();
    });

    it("answers 409 RUNNER_QUEUE_STALE when the set differs", async () => {
        reorderQueueMock.mockResolvedValue("stale");
        const response = await PUT(request("PUT", { runIds: ["r1", "zz"] }));
        expect(response.status).toBe(409);
        expect(await response.json()).toEqual({
            error: { code: "RUNNER_QUEUE_STALE" },
        });
    });

    it("saves the order for the signed-in person and returns the queue", async () => {
        reorderQueueMock.mockResolvedValue("ok");
        const response = await PUT(request("PUT", { runIds: ["r1"] }));
        expect(response.status).toBe(200);
        expect(reorderQueueMock).toHaveBeenCalledWith("p-octo", ["r1"], NOW);
        const body = (await response.json()) as {
            data: { waiting: unknown[] };
        };
        expect(body.data.waiting).toHaveLength(1);
    });
});
