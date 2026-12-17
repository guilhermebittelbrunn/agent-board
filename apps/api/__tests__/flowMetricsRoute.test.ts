/** biome-ignore-all lint/style/noMagicNumbers: counts, durations and instants are the fixtures of these cases; naming each one would hide what the case proves. */
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    capability: "" as string,
    runs: vi.fn(),
    events: vi.fn(),
    cards: vi.fn(),
    cycles: vi.fn(),
    stageUpdates: vi.fn(),
    triggers: vi.fn(),
}));

const BOARD_ID = "b1";
const BOARD = {
    id: BOARD_ID,
    config: {
        stages: [
            { key: "analyze", name: "Análise" },
            { key: "pr", name: "PR", pullRequest: { base: "main" } },
        ],
    },
};

vi.mock("@/app/(guards)/board", () => ({
    requireBoardApi:
        (
            capability: string,
            handler: (req: NextRequest, ctx: unknown) => Promise<Response>
        ) =>
        async (req: NextRequest, ctx: { params: Promise<unknown> }) => {
            mocks.capability = capability;
            return handler(req, { params: await ctx.params, board: BOARD });
        },
}));
vi.mock("@/(shared)/repositories/run.repository", () => ({
    runRepository: {
        listFinishedSince: mocks.runs,
        findTriggers: mocks.triggers,
    },
}));
vi.mock("@/(shared)/repositories/card-event.repository", () => ({
    cardEventRepository: {
        listPersonEventsSince: mocks.events,
        listStageUpdates: mocks.stageUpdates,
    },
}));
vi.mock("@/(shared)/repositories/card.repository", () => ({
    cardRepository: { listDoneSince: mocks.cards },
}));
vi.mock("@/(shared)/repositories/cycle.repository", () => ({
    cycleRepository: { listByBoard: mocks.cycles },
}));

const route = await import("@/app/(routes)/boards/[id]/metrics/route");

const get = (query = "") =>
    new Request(`http://localhost/boards/${BOARD_ID}/metrics${query}`, {
        method: "GET",
    }) as unknown as NextRequest;
const params = () => ({ params: Promise.resolve({ id: BOARD_ID }) });
const errorCode = async (response: Response) =>
    ((await response.json()) as { error: { code: string } }).error.code;

beforeEach(() => {
    mocks.runs.mockReset().mockResolvedValue([]);
    mocks.events.mockReset().mockResolvedValue([]);
    mocks.cards.mockReset().mockResolvedValue([]);
    mocks.cycles.mockReset().mockResolvedValue([]);
    mocks.stageUpdates.mockReset().mockResolvedValue([]);
    mocks.triggers.mockReset().mockResolvedValue(new Map());
});

const doneCard = (slug: string) => ({
    id: `${BOARD_ID}__${slug}`,
    slug,
    title: slug,
    movedAt: new Date().toISOString(),
    doneBySync: false,
    deletedAt: null,
    pullRequest: null,
});

const update = (runId: string, markdown: string, createdAt: string) => ({
    type: "update",
    author: { kind: "agent", name: "observador-tarefa" },
    markdown,
    runId,
    createdAt,
});

type Deliveries = {
    data: {
        deliveries: { slug: string; observation: string | null }[];
    };
};

describe("GET /boards/[id]/metrics", () => {
    it("answers the metrics for the default period and asks for the view capability", async () => {
        const response = await route.GET(get(), params());

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(mocks.capability).toBe("view");
        const { data } = (await response.json()) as {
            data: { period: number; timeZone: string; stages: unknown[] };
        };
        expect(data.period).toBe(7);
        expect(data.timeZone).toBe("UTC");
        expect(data.stages).toHaveLength(2);
    });

    it("reads each repository with the one-day-wider window and the ceiling", async () => {
        const before = Date.now();
        await route.GET(get("?period=30"), params());

        const [boardId, since, limit] = mocks.runs.mock.calls[0] ?? [];
        expect(boardId).toBe(BOARD_ID);
        expect(limit).toBe(1000);
        const expected = 31 * 86_400_000;
        const gap = before - (since as Date).getTime();
        expect(Math.abs(gap - expected)).toBeLessThan(10_000);
        expect(mocks.events.mock.calls[0]?.[2]).toBe(1000);
        expect(mocks.cards.mock.calls[0]?.[2]).toBe(500);
    });

    it("flags truncated when a query reaches its ceiling", async () => {
        mocks.cards.mockResolvedValue(
            Array.from({ length: 500 }, () => ({
                movedAt: null,
                doneBySync: false,
                deletedAt: null,
            }))
        );
        const response = await route.GET(get(), params());
        const { data } = (await response.json()) as {
            data: { truncated: boolean };
        };
        expect(data.truncated).toBe(true);
    });

    it("answers each delivery with the observation of the stage command run, not the pull request report", async () => {
        mocks.cards.mockResolvedValue([doneCard("a"), doneCard("b")]);
        mocks.stageUpdates.mockImplementation(async (cardId: string) =>
            cardId.endsWith("__a")
                ? [
                      update(
                          "r1",
                          "### Observação\n\nPassa a listar.",
                          "2026-12-01T10:00:00Z"
                      ),
                      update(
                          "r2",
                          "Relatório do mediate.",
                          "2026-12-02T10:00:00Z"
                      ),
                  ]
                : []
        );
        mocks.triggers.mockResolvedValue(
            new Map([
                ["r1", "drag"],
                ["r2", "pr_comment"],
            ])
        );

        const response = await route.GET(get(), params());
        const { data } = (await response.json()) as Deliveries;

        expect(mocks.stageUpdates).toHaveBeenCalledWith("b1__a", "pr");
        expect(
            data.deliveries.map((item) => [item.slug, item.observation])
        ).toEqual([
            ["a", "Passa a listar."],
            ["b", null],
        ]);
    });

    it("does not look for observations when the board has no pull request stage", async () => {
        const stages = BOARD.config.stages;
        BOARD.config.stages = [stages[0] as (typeof stages)[number]];
        mocks.cards.mockResolvedValue([doneCard("a")]);
        try {
            const response = await route.GET(get(), params());
            const { data } = (await response.json()) as Deliveries;
            expect(data.deliveries[0]?.observation).toBeNull();
            expect(mocks.stageUpdates).not.toHaveBeenCalled();
        } finally {
            BOARD.config.stages = stages;
        }
    });

    it("answers 200 with empty observations when reading them fails", async () => {
        mocks.cards.mockResolvedValue([doneCard("a")]);
        mocks.stageUpdates.mockRejectedValue(new Error("boom"));

        const response = await route.GET(get(), params());
        const { data } = (await response.json()) as Deliveries;

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(data.deliveries).toHaveLength(1);
        expect(data.deliveries[0]?.observation).toBeNull();
    });

    it.each([
        "?period=14",
        "?timeZone=Mars/Base",
        `?timeZone=${"a".repeat(65)}`,
    ])("rejects %s with VALIDATION_FAILED", async (query) => {
        const response = await route.GET(get(query), params());
        expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
        expect(await errorCode(response)).toBe("VALIDATION_FAILED");
    });

    it("answers 503 FLOW_METRICS_INDEX_MISSING without the index", async () => {
        mocks.runs.mockRejectedValue(
            Object.assign(
                new Error(
                    "9 FAILED_PRECONDITION: The query requires an index."
                ),
                { code: 9 }
            )
        );
        const response = await route.GET(get(), params());
        expect(response.status).toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
        expect(await errorCode(response)).toBe("FLOW_METRICS_INDEX_MISSING");
    });
});
