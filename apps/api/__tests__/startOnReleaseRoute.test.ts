import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cardMapper } from "@/(shared)/mappers/card.mapper";
import type { StartOnReleaseDecision } from "@/(shared)/repositories/card.repository";

const { findMock, setMock, capabilityMock } = vi.hoisted(() => ({
    findMock: vi.fn(),
    setMock: vi.fn(),
    capabilityMock: vi.fn(),
}));

vi.mock("@/app/(guards)/board", () => ({
    requireBoardApi: (
        capability: string,
        handler: (req: NextRequest, ctx: unknown) => Promise<Response>
    ) => {
        capabilityMock(capability);
        return (req: NextRequest) =>
            handler(req, {
                board: { id: "b1" },
                params: { id: "b1", slug: "x" },
                profile: { id: "u1" },
                member: { login: "octo", githubId: "7" },
            });
    },
}));
vi.mock("@/(shared)/lib/card-artifact-image", () => ({
    presentCard: (card: unknown) => Promise.resolve(card),
}));
vi.mock("@/(shared)/repositories/card.repository", () => ({
    cardRepository: { findBySlug: findMock, setStartOnRelease: setMock },
}));

const { POST } = await import(
    "@/app/(routes)/boards/[id]/cards/[slug]/start-on-release/route"
);

const dependency = { reason: "dependency_pending", slug: "a", status: "x" };
let stored: Record<string, unknown>;
let written: Record<string, unknown> | null;

const current = () => cardMapper.toDTO({ id: "b1__x", ...stored });

const call = async (body: unknown) => {
    const text = JSON.stringify(body);
    const response = await POST(
        {
            headers: new Headers({ "content-type": "application/json" }),
            body: new Blob([text]).stream(),
            json: () => Promise.resolve(body),
            text: () => Promise.resolve(text),
        } as unknown as NextRequest,
        {} as never
    );
    return {
        status: response.status,
        body: (await response.json()) as {
            data?: unknown;
            error?: { code: string };
        },
    };
};

beforeEach(() => {
    stored = { boardId: "b1", slug: "x", blockers: [dependency] };
    written = null;
    findMock.mockReset().mockImplementation(() => Promise.resolve(current()));
    setMock
        .mockReset()
        .mockImplementation(
            (
                _id: string,
                decide: (card: unknown) => StartOnReleaseDecision
            ) => {
                const result = decide(current());
                if (!result.ok) {
                    return Promise.resolve(result);
                }
                written = result.patch;
                return Promise.resolve({ ok: true, card: current() });
            }
        );
});

describe("POST /boards/[id]/cards/[slug]/start-on-release", () => {
    it("takes the role that triggers a stage", () => {
        expect(capabilityMock).toHaveBeenCalledWith("trigger");
    });

    it("marks with the person of the session", async () => {
        const { status } = await call({ enabled: true, userId: "intruder" });

        expect(status).toBe(HTTP_STATUS.OK);
        expect(written).toEqual({
            startOnRelease: {
                userId: "u1",
                login: "octo",
                githubId: "7",
                at: expect.any(Date),
            },
        });
    });

    it("keeps the first mark, and undoes it in any state", async () => {
        stored = {
            ...stored,
            blockers: [],
            startOnRelease: { userId: "u2", login: "first", at: new Date() },
        };

        await call({ enabled: true });
        expect(written).toBeNull();

        await call({ enabled: false });
        expect(written).toEqual({ startOnRelease: null });
    });

    it("answers 409 for a card that dependencies do not hold", async () => {
        stored = { ...stored, blockers: [] };

        const { status, body } = await call({ enabled: true });

        expect(status).toBe(HTTP_STATUS.CONFLICT);
        expect(body.error?.code).toBe("CARD_START_ON_RELEASE_UNAVAILABLE");
    });

    it("answers 400 without a boolean and 404 for an unknown slug", async () => {
        expect((await call({ enabled: "yes" })).status).toBe(
            HTTP_STATUS.BAD_REQUEST
        );

        findMock.mockResolvedValue(null);
        const { status, body } = await call({ enabled: true });

        expect(status).toBe(HTTP_STATUS.NOT_FOUND);
        expect(body.error?.code).toBe("CARD_NOT_FOUND");
    });
});
