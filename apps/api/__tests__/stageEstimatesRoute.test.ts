/** biome-ignore-all lint/style/noMagicNumbers: durations and instants are the fixtures of these cases; naming each one would hide what the case proves. */
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
    capability: "" as string,
    runs: vi.fn(),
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
    runRepository: { listFinishedSince: mocks.runs },
}));

const route = await import("@/app/(routes)/boards/[id]/stage-estimates/route");

const call = () =>
    route.GET(
        new Request(
            `http://localhost/boards/${BOARD_ID}/stage-estimates`
        ) as unknown as NextRequest,
        { params: Promise.resolve({ id: BOARD_ID }) }
    );

const run = (minutes: number, overrides: Record<string, unknown> = {}) => ({
    kind: "card",
    stageKey: "analyze",
    trigger: "drag",
    outcome: "success",
    claimedAt: null,
    startedAt: "2026-12-05T10:00:00.000Z",
    finishedAt: new Date(
        Date.parse("2026-12-05T10:00:00.000Z") + minutes * 60_000
    ).toISOString(),
    deletedAt: null,
    ...overrides,
});

beforeEach(() => {
    mocks.runs.mockReset().mockResolvedValue([]);
});

describe("GET /boards/:id/stage-estimates", () => {
    it("asks for the view role and reads the 200 latest finished runs once", async () => {
        await call();

        expect(mocks.capability).toBe("view");
        expect(mocks.runs).toHaveBeenCalledTimes(1);
        expect(mocks.runs).toHaveBeenCalledWith(BOARD_ID, new Date(0), 200);
    });

    it("answers the estimates in board order and skips deleted runs", async () => {
        mocks.runs.mockResolvedValue([
            ...[10, 20, 30, 40, 50].map((m) => run(m)),
            run(999, { deletedAt: "2026-12-06T00:00:00.000Z" }),
        ]);

        const response = await call();
        const body = (await response.json()) as {
            data: {
                computedAt: string;
                stages: {
                    stageKey: string;
                    samples: number;
                    medianMs: number | null;
                }[];
            };
        };

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(typeof body.data.computedAt).toBe("string");
        expect(body.data.stages).toEqual([
            {
                stageKey: "analyze",
                samples: 5,
                medianMs: 30 * 60_000,
                p80Ms: 40 * 60_000,
            },
            { stageKey: "pr", samples: 0, medianMs: null, p80Ms: null },
        ]);
    });

    it("answers 503 STAGE_ESTIMATES_INDEX_MISSING without the index", async () => {
        mocks.runs.mockRejectedValue(
            Object.assign(
                new Error(
                    "9 FAILED_PRECONDITION: The query requires an index."
                ),
                { code: 9 }
            )
        );

        const response = await call();

        expect(response.status).toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
        expect(
            ((await response.json()) as { error: { code: string } }).error.code
        ).toBe("STAGE_ESTIMATES_INDEX_MISSING");
    });
});
