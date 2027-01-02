import {
    type BoardRole,
    type CycleAdvance,
    type CycleState,
    canTriggerStages,
    canViewBoard,
    parseBoardConfig,
} from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";
import type {
    CycleItemRecord,
    CycleRecord,
} from "@/(shared)/mappers/cycle.mapper";
import type {
    NewCycle,
    QueueEditDecision,
} from "@/(shared)/repositories/cycle.repository";
import {
    createFakeCardRepository,
    type FakeCardRepository,
} from "./fakeCardRepository";

const BOARD_ID = "b1";
const NOW_ISO = "2026-11-27T22:00:00.000Z";
const ONE_MINUTE_MS = 60_000;
const ONE_HOUR_MS = 3_600_000;

const {
    access,
    cardStore,
    cycles,
    triggerMock,
    pumpBoardMock,
    stopRunMock,
    contextMock,
    notifyCycleFinishedMock,
    startNextQueuedMock,
} = vi.hoisted(() => ({
    access: { role: "operator" as string },
    cardStore: { current: null as unknown },
    cycles: new Map<string, Record<string, unknown>>(),
    triggerMock: vi.fn(),
    pumpBoardMock: vi.fn(),
    stopRunMock: vi.fn(),
    contextMock: vi.fn(),
    notifyCycleFinishedMock: vi.fn(),
    startNextQueuedMock: vi.fn(),
}));

const parsed = parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid);
if (!parsed.success) {
    throw new Error("sample config is invalid");
}
const board = {
    id: BOARD_ID,
    config: parsed.data,
    repository: { owner: "agent-board-demo", name: "sample-app" },
    stageSettings: {},
};

vi.mock("@/(shared)/lib/board-notifications", () => ({
    notifyStageResult: vi.fn(),
    notifyDiscoveryFinished: vi.fn(),
    notifyCycleFinished: (...args: unknown[]) =>
        notifyCycleFinishedMock(...args),
    notifyPullRequest: vi.fn(),
}));

vi.mock("@/app/(guards)/board", () => ({
    requireBoardApi:
        (
            capability: "view" | "trigger",
            handler: (req: NextRequest, ctx: unknown) => Promise<Response>
        ) =>
        async (req: NextRequest, ctx: { params: Promise<unknown> }) => {
            const role = access.role as BoardRole;
            const allowed =
                capability === "view"
                    ? canViewBoard(role)
                    : canTriggerStages(role);
            if (!allowed) {
                return Response.json(
                    { error: { code: "BOARD_FORBIDDEN" } },
                    { status: 403 }
                );
            }
            return handler(req, {
                params: await ctx.params,
                board,
                profile: { id: "u1" },
                member: { login: "octo" },
            });
        },
}));

vi.mock("@/(shared)/lib/orchestrator/tick-safely", () => ({
    tickSafely: () => Promise.resolve(),
}));

vi.mock("@/(shared)/lib/orchestrator/orchestrator", () => ({
    triggerStage: (...args: unknown[]) => triggerMock(...args),
    pumpBoard: (...args: unknown[]) => pumpBoardMock(...args),
    stopRun: (...args: unknown[]) => stopRunMock(...args),
}));

vi.mock("@/(shared)/lib/orchestrator/executor-choice", () => ({
    executorContextFor: (...args: unknown[]) => contextMock(...args),
}));

type Context = {
    hasOnlineRunner: boolean;
    onlineSlots: number;
    cloudStages: Set<string>;
};
const contextOf = (overrides: Partial<Context> = {}): Context => ({
    hasOnlineRunner: true,
    onlineSlots: 1,
    cloudStages: new Set(),
    ...overrides,
});

vi.mock("@/(shared)/lib/orchestrator/cycle-work", () => ({
    driveCycle: vi.fn(),
    endCycleRun: vi.fn(),
}));
vi.mock("@/(shared)/repositories/card.repository", () => ({
    cardRepository: new Proxy(
        {},
        {
            get: (_target, property: string) =>
                (
                    (cardStore.current as FakeCardRepository)
                        .repository as unknown as Record<string, unknown>
                )[property],
        }
    ),
}));

vi.mock("@/(shared)/repositories/card-event.repository", () => ({
    cardEventRepository: {
        listByCycle: () =>
            Promise.resolve([
                {
                    id: "e1",
                    boardId: BOARD_ID,
                    cardId: `${BOARD_ID}__alpha`,
                    stageKey: "analyze",
                    lane: "stage",
                    author: { kind: "agent", name: "planejador-tarefa" },
                    runId: "r1",
                    createdAt: NOW_ISO,
                    updatedAt: NOW_ISO,
                    type: "report",
                    markdown: "### Análise",
                    outcome: "success",
                    decisions: [
                        {
                            decision: "Busca só pelo título.",
                            rule: "spec",
                            product: true,
                        },
                    ],
                    infraPending: [],
                    decisionReviews: {},
                },
            ]),
    },
}));

/** In-memory cycles read through the real mapper, with the board lock of the real repository. */
vi.mock("@/(shared)/repositories/cycle.repository", async () => {
    const { cycleBusySlugs } = await import("@repo/kanban-contract");
    const { cycleMapper } = await import("@/(shared)/mappers/cycle.mapper");
    const lock = { runningCycleId: null as string | null };
    const read = (id: string): CycleRecord | null => {
        const document = cycles.get(id);
        return document ? cycleMapper.toDTO({ id, ...document }) : null;
    };
    const setPaused = (id: string, paused: boolean) => {
        const stored = read(id);
        if (stored === null) {
            return { ok: false, code: "CYCLE_NOT_FOUND", status: 404 };
        }
        if (stored.status === "queued") {
            return { ok: false, code: "CYCLE_NOT_STARTED", status: 409 };
        }
        if (stored.status !== "running" && stored.status !== "paused") {
            return { ok: false, code: "CYCLE_NOT_ACTIVE", status: 409 };
        }
        const changed = (stored.status === "paused") !== paused;
        cycles.set(id, {
            ...cycles.get(id),
            status: paused ? "paused" : "running",
        });
        return { ok: true, changed, cycle: read(id) };
    };
    return {
        cycleRepository: {
            lock,
            findById: (id: string) => Promise.resolve(read(id)),
            findInBoard: (boardId: string, id: string) => {
                const cycle = read(id);
                return Promise.resolve(
                    cycle?.boardId === boardId ? cycle : null
                );
            },
            listByBoard: (boardId: string) =>
                Promise.resolve(
                    [...cycles.keys()]
                        .map(read)
                        .filter((cycle) => cycle?.boardId === boardId)
                ),
            createOnBoard: ({ cycle }: { cycle: NewCycle; now: Date }) => {
                const busy = cycleBusySlugs(
                    [...cycles.keys()].flatMap((key) => read(key) ?? [])
                );
                if (cycle.items.some((item) => busy.has(item.slug))) {
                    return Promise.resolve({
                        ok: false,
                        code: "CYCLE_SPEC_BUSY",
                        status: 409,
                    });
                }
                const id = `c${cycles.size + 1}`;
                const running = lock.runningCycleId === null;
                cycles.set(id, {
                    ...cycle,
                    status: running ? "running" : "queued",
                    endReason: null,
                    stoppedBy: null,
                    startedAt: running ? NOW_ISO : null,
                    finishedAt: null,
                    createdAt: NOW_ISO,
                    updatedAt: NOW_ISO,
                    deletedAt: null,
                });
                if (running) {
                    lock.runningCycleId = id;
                }
                return Promise.resolve({ ok: true, cycle: read(id) });
            },
            applyAdvance: (
                id: string,
                decide: (
                    cycle: CycleState<CycleItemRecord>
                ) => CycleAdvance<CycleItemRecord>
            ) => {
                const stored = read(id);
                if (stored === null) {
                    return Promise.resolve(null);
                }
                const decided = decide(stored);
                cycles.set(id, { ...cycles.get(id), ...decided.cycle });
                if (decided.ended && lock.runningCycleId === id) {
                    lock.runningCycleId = null;
                }
                return Promise.resolve({ ...decided, cycle: read(id) });
            },
            startNextQueued: (...args: unknown[]) => {
                startNextQueuedMock(...args);
                return Promise.resolve(null);
            },
            editQueue: ({
                boardId,
                cycleId,
                by,
                now,
                decide,
            }: {
                boardId: string;
                cycleId: string;
                by: { userId: string; login: string };
                now: Date;
                decide: (cycle: CycleRecord) => QueueEditDecision;
            }) => {
                const stored = read(cycleId);
                const refuse = (code: string, status: number) =>
                    Promise.resolve({ ok: false, code, status });
                if (stored === null || stored.boardId !== boardId) {
                    return refuse("CYCLE_NOT_FOUND", HTTP_STATUS.NOT_FOUND);
                }
                if (stored.status === "queued") {
                    return refuse("CYCLE_NOT_STARTED", HTTP_STATUS.CONFLICT);
                }
                if (stored.status !== "running" && stored.status !== "paused") {
                    return refuse("CYCLE_NOT_ACTIVE", HTTP_STATUS.CONFLICT);
                }
                const decided = decide(stored);
                if (!decided.ok) {
                    return Promise.resolve(decided);
                }
                const { advanced, change } = decided;
                cycles.set(cycleId, {
                    ...cycles.get(cycleId),
                    ...advanced.cycle,
                    queueChanges: [
                        ...stored.queueChanges,
                        { ...change, by, at: now.toISOString() },
                    ],
                });
                if (advanced.ended && lock.runningCycleId === cycleId) {
                    lock.runningCycleId = null;
                }
                return Promise.resolve({
                    ok: true,
                    ...advanced,
                    cycle: read(cycleId),
                });
            },
            pause: ({ cycleId }: { cycleId: string }) =>
                Promise.resolve(setPaused(cycleId, true)),
            resume: ({ cycleId }: { cycleId: string }) =>
                Promise.resolve(setPaused(cycleId, false)),
            stop: ({ cycleId }: { cycleId: string }) => {
                const stored = read(cycleId);
                if (stored === null) {
                    return Promise.resolve({
                        ok: false,
                        code: "CYCLE_NOT_FOUND",
                        status: 404,
                    });
                }
                if (stored.status !== "queued" && stored.status !== "running") {
                    return Promise.resolve({
                        ok: false,
                        code: "CYCLE_NOT_ACTIVE",
                        status: 409,
                    });
                }
                cycles.set(cycleId, {
                    ...cycles.get(cycleId),
                    status: "stopped",
                    endReason: "stopped",
                });
                if (lock.runningCycleId === cycleId) {
                    lock.runningCycleId = null;
                }
                return Promise.resolve({
                    ok: true,
                    wasRunning: stored.status === "running",
                    cycle: read(cycleId),
                });
            },
        },
    };
});

const { GET, POST } = await import("@/app/(routes)/boards/[id]/cycles/route");
const { GET: GET_ONE } = await import(
    "@/app/(routes)/boards/[id]/cycles/[cycleId]/route"
);
const { POST: STOP } = await import(
    "@/app/(routes)/boards/[id]/cycles/[cycleId]/stop/route"
);
const { POST: PAUSE } = await import(
    "@/app/(routes)/boards/[id]/cycles/[cycleId]/pause/route"
);
const { POST: RESUME } = await import(
    "@/app/(routes)/boards/[id]/cycles/[cycleId]/resume/route"
);
const { POST: REVIEW } = await import(
    "@/app/(routes)/boards/[id]/cycles/[cycleId]/decisions/route"
);
const { POST: QUEUE } = await import(
    "@/app/(routes)/boards/[id]/cycles/[cycleId]/queue/route"
);
const { cycleRepository } = await import(
    "@/(shared)/repositories/cycle.repository"
);

let cards: FakeCardRepository;

const request = (body?: unknown) =>
    new Request("http://localhost/api", {
        method: body === undefined ? "GET" : "POST",
        body: body === undefined ? undefined : JSON.stringify(body),
        headers: { "content-type": "application/json" },
    }) as unknown as NextRequest;

const boardParams = { params: Promise.resolve({ id: BOARD_ID }) };
const cycleParams = (cycleId: string) => ({
    params: Promise.resolve({ id: BOARD_ID, cycleId }),
});

const options = { until: "pull_request", concurrency: 1, onFailure: "skip" };

async function errorOf(response: Response) {
    const body = (await response.json()) as { error: { code: string } };
    return { status: response.status, code: body.error.code };
}

const create = (slugs: string[], overrides: Record<string, unknown> = {}) =>
    POST(
        request({ slugs, options: { ...options, ...overrides } }),
        boardParams
    );

afterEach(() => {
    vi.unstubAllEnvs();
});

beforeEach(() => {
    access.role = "operator";
    cycles.clear();
    Object.assign((cycleRepository as unknown as { lock: object }).lock, {
        runningCycleId: null,
    });
    cards = createFakeCardRepository();
    cardStore.current = cards;
    for (const slug of ["alpha", "beta", "gamma"]) {
        cards.seed(BOARD_ID, slug);
    }
    triggerMock.mockReset();
    triggerMock.mockResolvedValue({ ok: true });
    pumpBoardMock.mockReset();
    pumpBoardMock.mockResolvedValue(undefined);
    stopRunMock.mockReset();
    stopRunMock.mockResolvedValue({ ok: true });
    contextMock.mockReset();
    contextMock.mockResolvedValue(contextOf());
    for (const variable of [
        "FIRESTORE_EMULATOR_HOST",
        "FIREBASE_AUTH_EMULATOR_HOST",
        "NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST",
    ]) {
        vi.stubEnv(variable, "");
    }
    notifyCycleFinishedMock.mockReset();
    startNextQueuedMock.mockReset();
});

describe("POST /boards/:id/cycles", () => {
    it("starts the cycle and triggers the first spec only", async () => {
        const response = await create(["alpha", "beta"]);
        const { data } = (await response.json()) as {
            data: { status: string; items: { status: string }[] };
        };

        expect(response.status).toBe(HTTP_STATUS.CREATED);
        expect(data.status).toBe("running");
        expect(data.items.map((item) => item.status)).toEqual([
            "running",
            "pending",
        ]);
        expect(triggerMock).toHaveBeenCalledTimes(1);
        expect(triggerMock).toHaveBeenCalledWith(
            expect.objectContaining({
                slug: "alpha",
                stageKey: "analyze",
                trigger: "cycle",
                cycleId: expect.any(String),
                by: { userId: "u1", login: "octo" },
            })
        );
    });

    it("copies the files of each card and skips the item that shares one with a running spec", async () => {
        contextMock.mockResolvedValue(contextOf({ onlineSlots: 2 }));
        for (const [slug, contendsOn] of [
            ["alpha", ["x.ts"]],
            ["beta", ["x.ts"]],
            ["gamma", []],
        ] as const) {
            cards.seed(BOARD_ID, slug, {
                spec: {
                    path: `specs/features/${slug}.md`,
                    sha: "seeded",
                    status: "approved",
                    contendsOn,
                },
            });
        }
        const response = await create(["alpha", "beta", "gamma"], {
            concurrency: 2,
        });
        const { data } = (await response.json()) as {
            data: { items: { status: string; contendsOn: string[] }[] };
        };

        expect(data.items.map((item) => item.contendsOn)).toEqual([
            ["x.ts"],
            ["x.ts"],
            [],
        ]);
        expect(data.items.map((item) => item.status)).toEqual([
            "running",
            "pending",
            "running",
        ]);
        expect(triggerMock.mock.calls.map(([call]) => call.slug)).toEqual([
            "alpha",
            "gamma",
        ]);
    });

    it("queues a second cycle while one runs", async () => {
        await create(["alpha"]);
        const response = await create(["beta"]);
        const { data } = (await response.json()) as {
            data: { status: string };
        };

        expect(response.status).toBe(HTTP_STATUS.CREATED);
        expect(data.status).toBe("queued");
        expect(triggerMock).toHaveBeenCalledTimes(1);
    });

    it("fails an item whose trigger is refused and moves on", async () => {
        triggerMock
            .mockResolvedValueOnce({
                ok: false,
                code: "CARD_NOT_READY",
                status: 409,
            })
            .mockResolvedValueOnce({ ok: true });
        const response = await create(["alpha", "beta"]);
        const { data } = (await response.json()) as {
            data: { items: { status: string; code: string | null }[] };
        };

        expect(data.items).toMatchObject([
            { status: "failed", code: "CARD_NOT_READY" },
            { status: "running", code: null },
        ]);
    });

    it("fails an item whose trigger throws instead of holding the cycle", async () => {
        triggerMock
            .mockRejectedValueOnce(new Error("firestore down"))
            .mockResolvedValueOnce({ ok: true });
        const response = await create(["alpha", "beta"]);
        const { data } = (await response.json()) as {
            data: { items: { status: string }[] };
        };

        expect(data.items.map((item) => item.status)).toEqual([
            "failed",
            "running",
        ]);
    });

    it("stops the cycle on a failed item when onFailure is stop", async () => {
        triggerMock.mockResolvedValueOnce({
            ok: false,
            code: "CARD_NOT_READY",
            status: 409,
        });
        const response = await create(["alpha", "beta"], {
            onFailure: "stop",
        });
        const { data } = (await response.json()) as {
            data: {
                status: string;
                endReason: string;
                items: { status: string }[];
            };
        };

        expect(data).toMatchObject({
            status: "stopped",
            endReason: "item_failed",
        });
        expect(data.items.map((item) => item.status)).toEqual([
            "failed",
            "skipped",
        ]);
        expect(triggerMock).toHaveBeenCalledTimes(1);
        expect(notifyCycleFinishedMock).toHaveBeenCalledTimes(1);
        expect(notifyCycleFinishedMock).toHaveBeenCalledWith(
            expect.objectContaining({ id: BOARD_ID }),
            expect.objectContaining({
                status: "stopped",
                endReason: "item_failed",
            })
        );
    });

    it("does not announce a cycle that is still running", async () => {
        await create(["alpha", "beta"]);

        expect(notifyCycleFinishedMock).not.toHaveBeenCalled();
    });

    it("refuses an empty list or a duplicated slug", async () => {
        expect(await errorOf(await create([]))).toEqual({
            status: 400,
            code: "VALIDATION_FAILED",
        });
        expect(await errorOf(await create(["alpha", "alpha"]))).toEqual({
            status: 400,
            code: "VALIDATION_FAILED",
        });
    });

    it("refuses a card outside Tasks, not ready or already running", async () => {
        cards.seed(BOARD_ID, "draft-like", { ready: false });
        cards.seed(BOARD_ID, "busy", { activeRunId: "r1" });
        cards.seed(BOARD_ID, "moving", { lane: "stage", stageKey: "develop" });
        for (const slug of ["draft-like", "busy", "moving", "missing"]) {
            expect(await errorOf(await create(["alpha", slug]))).toEqual({
                status: HTTP_STATUS.UNPROCESSABLE_ENTITY,
                code: "CYCLE_SPECS_INVALID",
            });
        }
    });

    it("refuses a spec already in an active cycle", async () => {
        await create(["alpha"]);
        expect(await errorOf(await create(["alpha", "beta"]))).toEqual({
            status: HTTP_STATUS.CONFLICT,
            code: "CYCLE_SPEC_BUSY",
        });
    });

    it("answers 503 when the person has no runner and the plan is automatic", async () => {
        contextMock.mockResolvedValue(contextOf({ hasOnlineRunner: false }));
        expect(await errorOf(await create(["alpha"]))).toEqual({
            status: HTTP_STATUS.SERVICE_UNAVAILABLE,
            code: "RUN_EXECUTOR_UNAVAILABLE",
        });
    });

    it("asks for two online runner slots to run two specs at once", async () => {
        contextMock.mockResolvedValue(contextOf({ onlineSlots: 1 }));
        expect(
            await errorOf(await create(["alpha", "beta"], { concurrency: 2 }))
        ).toEqual({
            status: HTTP_STATUS.CONFLICT,
            code: "CYCLE_RUNNERS_UNAVAILABLE",
        });
    });

    it("accepts two specs at once on one online runner with two slots", async () => {
        contextMock.mockResolvedValue(contextOf({ onlineSlots: 2 }));
        const response = await create(["alpha", "beta"], { concurrency: 2 });

        expect(response.status).toBe(HTTP_STATUS.CREATED);
    });

    it("lets the test executor run two at once without runners", async () => {
        vi.stubEnv("FIRESTORE_EMULATOR_HOST", "127.0.0.1:8080");
        contextMock.mockResolvedValue(
            contextOf({ hasOnlineRunner: false, onlineSlots: 0 })
        );
        const response = await create(["alpha", "beta"], { concurrency: 2 });

        expect(response.status).toBe(HTTP_STATUS.CREATED);
        expect(triggerMock).toHaveBeenCalledTimes(2);
    });

    it("stores the plan and hands it to the first trigger of each item", async () => {
        const allCloud = new Set(board.config.stages.map((stage) => stage.key));
        contextMock.mockResolvedValue(contextOf({ cloudStages: allCloud }));
        const response = await create(["alpha"], {
            requestedExecutor: "cloud",
        });
        const { data } = (await response.json()) as {
            data: {
                options: { requestedExecutor: string };
                executorPlan: { stageKey: string; executor: string }[];
            };
        };

        expect(data.options.requestedExecutor).toBe("cloud");
        expect(data.executorPlan.length).toBeGreaterThan(0);
        expect(
            data.executorPlan.every((entry) => entry.executor === "cloud")
        ).toBe(true);
        expect(triggerMock).toHaveBeenCalledWith(
            expect.objectContaining({ requestedExecutor: "cloud" })
        );
    });

    it("refuses the cloud when no stage of the cycle has a task, and local without a runner", async () => {
        expect(
            await errorOf(
                await create(["alpha"], { requestedExecutor: "cloud" })
            )
        ).toEqual({
            status: HTTP_STATUS.CONFLICT,
            code: "RUN_EXECUTOR_CHOICE_UNAVAILABLE",
        });
        contextMock.mockResolvedValue(contextOf({ hasOnlineRunner: false }));
        expect(
            await errorOf(
                await create(["alpha"], { requestedExecutor: "local" })
            )
        ).toEqual({
            status: HTTP_STATUS.CONFLICT,
            code: "RUN_EXECUTOR_CHOICE_UNAVAILABLE",
        });
    });

    it("asks no runner slots for two specs when the whole plan runs in the cloud", async () => {
        const allCloud = new Set(board.config.stages.map((stage) => stage.key));
        contextMock.mockResolvedValue(
            contextOf({
                hasOnlineRunner: false,
                onlineSlots: 0,
                cloudStages: allCloud,
            })
        );
        const response = await create(["alpha", "beta"], {
            concurrency: 2,
            requestedExecutor: "cloud",
        });

        expect(response.status).toBe(HTTP_STATUS.CREATED);
    });

    it("refuses a viewer before reading anything", async () => {
        access.role = "viewer";
        expect(await errorOf(await create(["alpha"]))).toEqual({
            status: HTTP_STATUS.FORBIDDEN,
            code: "BOARD_FORBIDDEN",
        });
        expect(triggerMock).not.toHaveBeenCalled();
    });
});

describe("GET /boards/:id/cycles and /cycles/:cycleId", () => {
    it("lists the board's cycles to a viewer", async () => {
        await create(["alpha"]);
        access.role = "viewer";
        const response = await GET(request(), boardParams);
        const { data } = (await response.json()) as {
            data: { startedByLogin: string }[];
        };

        expect(data).toHaveLength(1);
        expect(data[0]?.startedByLogin).toBe("octo");
        expect(data[0]).not.toHaveProperty("startedBy");
    });

    it("answers the detail with cards, decisions and activity", async () => {
        await create(["alpha", "beta"]);
        const response = await GET_ONE(request(), cycleParams("c1"));
        const { data } = (await response.json()) as {
            data: {
                cards: { slug: string }[];
                decisions: { slug: string; product: boolean }[];
                activity: unknown[];
            };
        };

        expect(data.cards.map((card) => card.slug)).toEqual(["alpha", "beta"]);
        expect(data.decisions).toEqual([
            expect.objectContaining({ slug: "alpha", product: true }),
        ]);
        expect(data.activity).toHaveLength(1);
    });

    it("closes an item whose card ended its run without advancing the cycle", async () => {
        await create(["alpha", "beta"]);
        cards.documents.set(`${BOARD_ID}__alpha`, {
            ...cards.documents.get(`${BOARD_ID}__alpha`),
            lane: "stage",
            stageKey: "pr",
            state: "idle",
            cycleId: null,
            activeRunId: null,
            lastRun: {
                id: "r9",
                stageKey: "pr",
                status: "finished",
                outcome: "success",
                endReason: "completed",
                finishedAt: new Date(Date.now() + ONE_MINUTE_MS),
            },
        });
        const response = await GET_ONE(request(), cycleParams("c1"));
        const { data } = (await response.json()) as {
            data: { cycle: { items: { status: string }[] } };
        };

        expect(data.cycle.items.map((item) => item.status)).toEqual([
            "done",
            "running",
        ]);
        expect(triggerMock).toHaveBeenLastCalledWith(
            expect.objectContaining({ slug: "beta" })
        );
    });

    it("leaves alone an item whose first run has not ended yet", async () => {
        await create(["alpha", "beta"]);
        const response = await GET_ONE(request(), cycleParams("c1"));
        const { data } = (await response.json()) as {
            data: { cycle: { items: { status: string }[] } };
        };

        expect(data.cycle.items.map((item) => item.status)).toEqual([
            "running",
            "pending",
        ]);
        expect(triggerMock).toHaveBeenCalledTimes(1);
    });

    it("fails an item whose trigger never linked its card", async () => {
        await create(["alpha", "beta"]);
        const longAgo = new Date(Date.now() - ONE_HOUR_MS).toISOString();
        const stored = cycles.get("c1") as { items: { startedAt: unknown }[] };
        cycles.set("c1", {
            ...stored,
            items: stored.items.map((item, index) =>
                index === 0 ? { ...item, startedAt: longAgo } : item
            ),
        });
        const response = await GET_ONE(request(), cycleParams("c1"));
        const { data } = (await response.json()) as {
            data: { cycle: { items: { status: string }[] } };
        };

        expect(data.cycle.items.map((item) => item.status)).toEqual([
            "failed",
            "running",
        ]);
    });

    it("starts the pending items of a running cycle that never advanced", async () => {
        cycles.set("c1", {
            boardId: BOARD_ID,
            status: "running",
            endReason: null,
            options,
            items: ["alpha", "beta"].map((slug) => ({
                slug,
                cardId: `${BOARD_ID}__${slug}`,
                title: slug,
                status: "pending",
                code: null,
                startedAt: null,
                endedAt: null,
            })),
            startedBy: { userId: "u1", login: "octo" },
            createdAt: NOW_ISO,
            updatedAt: NOW_ISO,
        });
        const response = await GET_ONE(request(), cycleParams("c1"));
        const { data } = (await response.json()) as {
            data: { cycle: { items: { status: string }[] } };
        };

        expect(data.cycle.items.map((item) => item.status)).toEqual([
            "running",
            "pending",
        ]);
        expect(triggerMock).toHaveBeenCalledTimes(1);
        expect(triggerMock).toHaveBeenCalledWith(
            expect.objectContaining({ slug: "alpha", trigger: "cycle" })
        );
    });

    it("answers 404 for a cycle of another board", async () => {
        cycles.set("other", {
            boardId: "b2",
            status: "running",
            options,
            items: [],
            startedBy: { userId: "u9", login: "x" },
            createdAt: NOW_ISO,
            updatedAt: NOW_ISO,
        });
        expect(
            await errorOf(await GET_ONE(request(), cycleParams("other")))
        ).toEqual({ status: 404, code: "CYCLE_NOT_FOUND" });
    });
});

describe("POST /boards/:id/cycles/:cycleId/stop", () => {
    it("stops the cycle and the live run of its card", async () => {
        await create(["alpha", "beta"]);
        cards.documents.set(`${BOARD_ID}__alpha`, {
            ...cards.documents.get(`${BOARD_ID}__alpha`),
            lane: "stage",
            stageKey: "analyze",
            activeRunId: "r1",
            cycleId: "c1",
        });
        const response = await STOP(request({}), cycleParams("c1"));
        const { data } = (await response.json()) as {
            data: { status: string; endReason: string };
        };

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(data).toMatchObject({ status: "stopped", endReason: "stopped" });
        expect(stopRunMock).toHaveBeenCalledWith(
            expect.objectContaining({ slug: "alpha" })
        );
        expect(notifyCycleFinishedMock).not.toHaveBeenCalled();
    });

    it("answers 409 for a cycle that already ended", async () => {
        await create(["alpha"]);
        await STOP(request({}), cycleParams("c1"));
        expect(
            await errorOf(await STOP(request({}), cycleParams("c1")))
        ).toEqual({ status: HTTP_STATUS.CONFLICT, code: "CYCLE_NOT_ACTIVE" });
    });

    it("refuses a viewer", async () => {
        await create(["alpha"]);
        access.role = "viewer";
        expect(
            await errorOf(await STOP(request({}), cycleParams("c1")))
        ).toEqual({ status: HTTP_STATUS.FORBIDDEN, code: "BOARD_FORBIDDEN" });
    });
});

describe("POST /boards/:id/cycles/:cycleId/pause and resume", () => {
    const statusOf = async (id: string) =>
        (
            (await (await GET_ONE(request(), cycleParams(id))).json()) as {
                data: { cycle: { status: string } };
            }
        ).data.cycle.status;

    it("pauses a running cycle without triggering anything", async () => {
        await create(["alpha", "beta"]);
        triggerMock.mockClear();
        const response = await PAUSE(request({}), cycleParams("c1"));
        const { data } = (await response.json()) as {
            data: { status: string };
        };

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(data.status).toBe("paused");
        expect(triggerMock).not.toHaveBeenCalled();
        expect(pumpBoardMock).not.toHaveBeenCalled();
    });

    it("answers 200 when pausing a paused cycle", async () => {
        await create(["alpha"]);
        await PAUSE(request({}), cycleParams("c1"));

        const again = await PAUSE(request({}), cycleParams("c1"));

        expect(again.status).toBe(HTTP_STATUS.OK);
        expect(await statusOf("c1")).toBe("paused");
    });

    it("resumes, filling the slots and releasing the queued runs", async () => {
        await create(["alpha", "beta"]);
        await PAUSE(request({}), cycleParams("c1"));
        pumpBoardMock.mockClear();

        const response = await RESUME(request({}), cycleParams("c1"));
        const { data } = (await response.json()) as {
            data: { status: string };
        };

        expect(data.status).toBe("running");
        expect(pumpBoardMock).toHaveBeenCalledTimes(1);
    });

    it("still releases the queue when resuming a cycle that is running", async () => {
        await create(["alpha"]);
        pumpBoardMock.mockClear();

        const response = await RESUME(request({}), cycleParams("c1"));

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(pumpBoardMock).toHaveBeenCalledTimes(1);
    });

    it("answers 409 CYCLE_NOT_STARTED for a queued cycle", async () => {
        await create(["alpha"]);
        await create(["beta"]);

        expect(
            await errorOf(await PAUSE(request({}), cycleParams("c2")))
        ).toEqual({ status: HTTP_STATUS.CONFLICT, code: "CYCLE_NOT_STARTED" });
    });

    it("answers 409 CYCLE_NOT_STARTED when resuming a queued cycle", async () => {
        await create(["alpha"]);
        await create(["beta"]);

        expect(
            await errorOf(await RESUME(request({}), cycleParams("c2")))
        ).toEqual({ status: HTTP_STATUS.CONFLICT, code: "CYCLE_NOT_STARTED" });
    });

    it("answers 409 CYCLE_NOT_ACTIVE for a stopped cycle", async () => {
        await create(["alpha"]);
        await STOP(request({}), cycleParams("c1"));

        for (const handler of [PAUSE, RESUME]) {
            expect(
                await errorOf(await handler(request({}), cycleParams("c1")))
            ).toEqual({
                status: HTTP_STATUS.CONFLICT,
                code: "CYCLE_NOT_ACTIVE",
            });
        }
    });

    it("refuses a viewer on pause, resume and decisions", async () => {
        await create(["alpha"]);
        access.role = "viewer";

        for (const handler of [PAUSE, RESUME, REVIEW]) {
            expect(
                await errorOf(await handler(request({}), cycleParams("c1")))
            ).toEqual({
                status: HTTP_STATUS.FORBIDDEN,
                code: "BOARD_FORBIDDEN",
            });
        }
    });
});

describe("POST /boards/:id/cycles/:cycleId/decisions", () => {
    it("answers 400 for a change without an answer or an index past 19", async () => {
        await create(["alpha"]);

        for (const body of [
            { verdict: "change", eventId: "e1", index: 0 },
            { verdict: "agree", eventId: "e1", index: 20 },
        ]) {
            expect(
                await errorOf(await REVIEW(request(body), cycleParams("c1")))
            ).toEqual({
                status: HTTP_STATUS.BAD_REQUEST,
                code: "VALIDATION_FAILED",
            });
        }
    });

    it("answers 404 for a cycle of another board", async () => {
        expect(
            await errorOf(
                await REVIEW(
                    request({ verdict: "agree", eventId: "e1", index: 0 }),
                    cycleParams("nope")
                )
            )
        ).toEqual({
            status: HTTP_STATUS.NOT_FOUND,
            code: "CYCLE_NOT_FOUND",
        });
    });
});

describe("an item whose card someone started by hand", () => {
    it("is skipped, not failed, and the cycle goes on with onFailure stop", async () => {
        triggerMock.mockResolvedValueOnce({
            ok: false,
            code: "CARD_RUN_ACTIVE",
            status: 409,
        });
        const response = await create(["alpha", "beta"], {
            onFailure: "stop",
        });
        const { data } = (await response.json()) as {
            data: {
                status: string;
                items: { status: string; code: string | null }[];
            };
        };

        expect(data.status).toBe("running");
        expect(data.items.map((item) => item.status)).toEqual([
            "skipped",
            "running",
        ]);
        expect(data.items[0]?.code).toBe("CARD_RUN_ACTIVE");
    });
});

describe("POST /boards/:id/cycles/:cycleId/queue", () => {
    type Item = {
        slug: string;
        status: string;
        removedByLogin: string | null;
    };
    const edit = (body: unknown, cycleId = "c1") =>
        QUEUE(request(body), cycleParams(cycleId));
    const itemsOf = async (response: Response) =>
        ((await response.json()) as { data: { items: Item[] } }).data.items;
    const moveUp = {
        action: "move",
        slug: "gamma",
        direction: "up",
        over: "beta",
    };
    const remove = (slug: string) => ({ action: "remove", slug });
    const settleFirst = () => {
        const stored = cycles.get("c1") as { items: CycleItemRecord[] };
        cycles.set("c1", {
            ...stored,
            items: stored.items.map((item, index) =>
                index === 0 ? { ...item, status: "done" } : item
            ),
        });
    };

    it("moves a pending item, for someone who did not start the cycle", async () => {
        await create(["alpha", "beta", "gamma"]);
        cycles.set("c1", {
            ...cycles.get("c1"),
            startedBy: { userId: "u9", login: "hubot" },
        });
        triggerMock.mockClear();

        const response = await edit(moveUp);

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect((await itemsOf(response)).map((item) => item.slug)).toEqual([
            "alpha",
            "gamma",
            "beta",
        ]);
        expect(triggerMock).not.toHaveBeenCalled();
    });

    it("takes an item out, naming who did it, and frees it for a new cycle", async () => {
        await create(["alpha", "beta", "gamma"]);

        const response = await edit(remove("beta"));
        const items = await itemsOf(response);

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(items.at(-1)).toMatchObject({
            slug: "beta",
            status: "removed",
            removedByLogin: "octo",
        });
        expect((await create(["beta"])).status).toBe(HTTP_STATUS.CREATED);
    });

    it.each(["running", "paused"] as const)(
        "finishes a %s cycle when the last pending item leaves and nothing runs",
        async (status) => {
            await create(["alpha", "beta"]);
            settleFirst();
            cycles.set("c1", { ...cycles.get("c1"), status });

            const response = await edit(remove("beta"));
            const { data } = (await response.json()) as {
                data: { status: string; endReason: string };
            };

            expect(data).toMatchObject({
                status: "finished",
                endReason: "completed",
            });
            expect(notifyCycleFinishedMock).toHaveBeenCalledTimes(1);
            expect(startNextQueuedMock).toHaveBeenCalledTimes(1);
        }
    );

    it("keeps the cycle going while an item still runs", async () => {
        await create(["alpha", "beta"]);

        const response = await edit(remove("beta"));
        const { data } = (await response.json()) as {
            data: { status: string };
        };

        expect(data.status).toBe("running");
        expect(notifyCycleFinishedMock).not.toHaveBeenCalled();
    });

    it("refuses each edit that no longer applies, writing nothing", async () => {
        await create(["alpha", "beta", "gamma"]);
        const before = cycles.get("c1");

        for (const [body, status, code] of [
            [remove("alpha"), HTTP_STATUS.CONFLICT, "CYCLE_ITEM_STARTED"],
            [remove("delta"), HTTP_STATUS.NOT_FOUND, "CYCLE_ITEM_NOT_FOUND"],
            [
                { ...moveUp, over: "alpha" },
                HTTP_STATUS.CONFLICT,
                "CYCLE_ORDER_CHANGED",
            ],
        ] as const) {
            expect(await errorOf(await edit(body))).toEqual({ status, code });
        }
        expect(cycles.get("c1")).toEqual(before);

        settleFirst();
        expect(await errorOf(await edit(remove("alpha")))).toEqual({
            status: HTTP_STATUS.CONFLICT,
            code: "CYCLE_ITEM_LEFT",
        });
    });

    it("refuses a queued, ended or unknown cycle", async () => {
        await create(["alpha"]);
        await create(["beta"]);

        expect(await errorOf(await edit(remove("beta"), "c2"))).toEqual({
            status: HTTP_STATUS.CONFLICT,
            code: "CYCLE_NOT_STARTED",
        });
        expect(await errorOf(await edit(remove("beta"), "nope"))).toEqual({
            status: HTTP_STATUS.NOT_FOUND,
            code: "CYCLE_NOT_FOUND",
        });
        await STOP(request({}), cycleParams("c1"));
        expect(await errorOf(await edit(remove("alpha")))).toEqual({
            status: HTTP_STATUS.CONFLICT,
            code: "CYCLE_NOT_ACTIVE",
        });
    });

    it("answers 404 for a cycle of another board and writes nothing", async () => {
        await create(["alpha", "beta"]);
        cycles.set("c1", { ...cycles.get("c1"), boardId: "other-board" });
        const before = cycles.get("c1");

        expect(await errorOf(await edit(remove("beta")))).toEqual({
            status: HTTP_STATUS.NOT_FOUND,
            code: "CYCLE_NOT_FOUND",
        });
        expect(cycles.get("c1")).toEqual(before);
    });

    it("answers 400 for a body it cannot read and 403 for a viewer", async () => {
        await create(["alpha", "beta"]);

        for (const body of [
            { action: "shuffle", slug: "beta" },
            { action: "remove", slug: "" },
            { action: "move", slug: "beta", direction: "up" },
        ]) {
            expect(await errorOf(await edit(body))).toEqual({
                status: HTTP_STATUS.BAD_REQUEST,
                code: "VALIDATION_FAILED",
            });
        }
        access.role = "viewer";
        expect(await errorOf(await edit(remove("beta")))).toEqual({
            status: HTTP_STATUS.FORBIDDEN,
            code: "BOARD_FORBIDDEN",
        });
    });
});
