/** biome-ignore-all lint/style/noMagicNumbers: HTTP statuses and counts are the expected values of these cases. */
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { continueStageMock, recordCardActionMock } = vi.hoisted(() => ({
    continueStageMock: vi.fn(),
    recordCardActionMock: vi.fn(),
}));

vi.mock("@/app/(guards)/board", () => ({
    requireBoardApi:
        (
            _capability: string,
            handler: (req: NextRequest, ctx: unknown) => Promise<Response>
        ) =>
        async (req: NextRequest, ctx: { params: Promise<unknown> }) =>
            handler(req, {
                params: await ctx.params,
                board: { id: "b1" },
                profile: { id: "u1" },
                member: { login: "octo" },
            }),
}));
vi.mock("@/(shared)/lib/orchestrator/continue-stage", () => ({
    continueStage: (...args: unknown[]) => continueStageMock(...args),
}));
vi.mock("@/(shared)/lib/activity-log", () => ({
    recordCardAction: (...args: unknown[]) => recordCardActionMock(...args),
}));
vi.mock("@/(shared)/lib/card-artifact-image", () => ({
    presentCard: async (card: unknown) => card,
}));

const route = await import(
    "@/app/(routes)/boards/[id]/cards/[slug]/continue/route"
);

const post = () =>
    route.POST(
        new Request("http://localhost/boards/b1/cards/s/continue", {
            method: "POST",
        }) as unknown as NextRequest,
        { params: Promise.resolve({ id: "b1", slug: "search-cards" }) }
    );

beforeEach(() => {
    continueStageMock.mockReset();
    recordCardActionMock.mockReset();
});

describe("POST /boards/[id]/cards/[slug]/continue", () => {
    it("answers 201 with the card and records the action", async () => {
        const card = { id: "b1__search-cards", state: "queued" };
        continueStageMock.mockResolvedValue({
            ok: true,
            card,
            run: { requestedExecutor: "local", modelOverride: null },
        });

        const response = await post();

        expect(response.status).toBe(HTTP_STATUS.CREATED);
        expect(await response.json()).toEqual({ data: card });
        expect(continueStageMock).toHaveBeenCalledWith({
            board: { id: "b1" },
            slug: "search-cards",
            by: { userId: "u1", login: "octo" },
        });
        expect(recordCardActionMock).toHaveBeenCalledWith(
            expect.anything(),
            card,
            "continue_stage",
            { requestedExecutor: "local", modelOverride: null }
        );
    });

    it.each([
        ["CARD_NOT_FOUND", 404],
        ["CARD_RUN_ACTIVE", 409],
        ["CARD_CONTINUE_UNAVAILABLE", 409],
        ["CARD_CONTINUE_LIMIT_REACHED", 409],
        ["CARD_CONTINUE_EXPIRED", 409],
        ["CARD_CONTINUE_NOT_OWNED", 403],
        ["CARD_CONTINUE_RUNNER_UNAVAILABLE", 409],
    ])(
        "passes %s through with status %i and records nothing",
        async (code, status) => {
            continueStageMock.mockResolvedValue({ ok: false, code, status });

            const response = await post();

            expect(response.status).toBe(status);
            expect(await response.json()).toEqual({ error: { code } });
            expect(recordCardActionMock).not.toHaveBeenCalled();
        }
    );
});
