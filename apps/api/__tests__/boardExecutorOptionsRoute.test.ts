import {
    type BoardRole,
    canTriggerStages,
    parseBoardConfig,
} from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";

const { access, optionsMock } = vi.hoisted(() => ({
    access: { role: "operator" as string },
    optionsMock: vi.fn(),
}));

const parsed = parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid);
if (!parsed.success) {
    throw new Error("sample config is invalid");
}
const board = { id: "b1", config: parsed.data };

vi.mock("@/app/(guards)/board", () => ({
    requireBoardApi:
        (
            _capability: "trigger",
            handler: (req: NextRequest, ctx: unknown) => Promise<Response>
        ) =>
        (req: NextRequest) =>
            canTriggerStages(access.role as BoardRole)
                ? handler(req, { board, profile: { id: "u1" } })
                : Promise.resolve(
                      Response.json(
                          { error: { code: "BOARD_FORBIDDEN" } },
                          { status: HTTP_STATUS.FORBIDDEN }
                      )
                  ),
}));

vi.mock("@/(shared)/lib/orchestrator/executor-choice", () => ({
    executorOptionsFor: (...args: unknown[]) => optionsMock(...args),
}));

const { GET } = await import(
    "@/app/(routes)/boards/[id]/executor-options/route"
);

const call = () =>
    GET(new Request("http://localhost/api") as unknown as NextRequest, {
        params: Promise.resolve({ id: "b1" }),
    });

beforeEach(() => {
    access.role = "operator";
    optionsMock.mockReset();
    optionsMock.mockResolvedValue({
        stages: { analyze: { local: "ready", cloud: true } },
        discovery: { local: null, cloud: true },
    });
});

describe("GET /boards/:id/executor-options", () => {
    it("answers the options of the signed-in person, and only booleans and states", async () => {
        const response = await call();

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(await response.json()).toEqual({
            data: {
                stages: { analyze: { local: "ready", cloud: true } },
                discovery: { local: null, cloud: true },
            },
        });
        expect(optionsMock).toHaveBeenCalledWith("u1", board, expect.any(Date));
    });

    it("refuses a viewer before reading anything", async () => {
        access.role = "viewer";

        const response = await call();

        expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
        expect(optionsMock).not.toHaveBeenCalled();
    });
});
