import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { resolveApiActorMock, findByReferenceIdMock, listWaitingOfMock } =
    vi.hoisted(() => ({
        resolveApiActorMock: vi.fn(),
        findByReferenceIdMock: vi.fn(),
        listWaitingOfMock: vi.fn(),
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
vi.mock("@/(shared)/lib/board-waiting", () => ({
    listWaitingOf: (...args: unknown[]) => listWaitingOfMock(...args),
}));

const { GET } = await import("@/app/(routes)/boards/waiting/route");

const PROFILE = { id: "p1", reference_id: "uid" };
const request = () =>
    ({
        method: "GET",
        url: "http://localhost:3002/boards/waiting",
        headers: new Headers(),
    }) as unknown as NextRequest;

beforeEach(() => {
    resolveApiActorMock.mockReset().mockResolvedValue({ uid: "uid" });
    findByReferenceIdMock.mockReset().mockResolvedValue(PROFILE);
    listWaitingOfMock.mockReset();
});

describe("GET /boards/waiting", () => {
    it("answers 401 without a session", async () => {
        resolveApiActorMock.mockResolvedValue(null);

        const response = await GET(request());

        expect(response.status).toBe(HTTP_STATUS.UNAUTHORIZED);
        expect(listWaitingOfMock).not.toHaveBeenCalled();
    });

    it("answers the counts of the person in context", async () => {
        const data = [
            {
                boardId: "b1",
                waitingInput: 1,
                failed: 0,
                awaitingPullRequest: 2,
            },
        ];
        listWaitingOfMock.mockResolvedValue(data);

        const response = await GET(request());

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(await response.json()).toEqual({ data });
        expect(listWaitingOfMock).toHaveBeenCalledWith(PROFILE);
    });
});
