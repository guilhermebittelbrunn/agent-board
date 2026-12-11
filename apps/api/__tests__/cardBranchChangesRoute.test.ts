import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GithubApiError } from "@/(shared)/lib/github/github-errors";

const { findBySlugMock, getGithubClientMock, readMock } = vi.hoisted(() => ({
    findBySlugMock: vi.fn(),
    getGithubClientMock: vi.fn(),
    readMock: vi.fn(),
}));

const BOARD = { id: "b1" };

vi.mock("@/app/(guards)/board", () => ({
    requireBoardApi:
        (
            _capability: string,
            handler: (req: NextRequest, ctx: unknown) => Promise<Response>
        ) =>
        async (req: NextRequest, ctx: { params: Promise<unknown> }) =>
            handler(req, { params: await ctx.params, board: BOARD }),
}));
vi.mock("@/(shared)/lib/github/github-client", () => ({
    getGithubClient: () => getGithubClientMock(),
}));
vi.mock("@/(shared)/repositories/card.repository", () => ({
    cardRepository: {
        findBySlug: (...args: unknown[]) => findBySlugMock(...args),
    },
}));
vi.mock("@/(shared)/lib/branch-changes/branch-changes-read", () => ({
    readCardBranchChanges: (...args: unknown[]) => readMock(...args),
}));

const { GET } = await import(
    "@/app/(routes)/boards/[id]/cards/[slug]/branch-changes/route"
);

const call = () =>
    GET(
        new Request(
            "http://localhost/boards/b1/cards/x/branch-changes"
        ) as unknown as NextRequest,
        { params: Promise.resolve({ id: "b1", slug: "x" }) }
    );

const codeOf = async (response: Response) =>
    ((await response.json()) as { error: { code: string } }).error.code;

beforeEach(() => {
    for (const mock of [findBySlugMock, getGithubClientMock, readMock]) {
        mock.mockReset();
    }
    findBySlugMock.mockResolvedValue({ id: "c1" });
    getGithubClientMock.mockReturnValue({});
    readMock.mockResolvedValue({
        status: "missing",
        base: "main",
        branch: null,
    });
});

describe("GET card branch changes", () => {
    it("answers with what the read returned, scoped to the board of the guard", async () => {
        const response = await call();

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(await response.json()).toEqual({
            data: { status: "missing", base: "main", branch: null },
        });
        expect(findBySlugMock).toHaveBeenCalledWith("b1", "x");
        expect(readMock).toHaveBeenCalledWith(
            expect.objectContaining({ board: BOARD, card: { id: "c1" } })
        );
    });

    it("answers 404 CARD_NOT_FOUND for an unknown slug", async () => {
        findBySlugMock.mockResolvedValue(null);

        const response = await call();

        expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
        expect(await codeOf(response)).toBe("CARD_NOT_FOUND");
        expect(readMock).not.toHaveBeenCalled();
    });

    it("answers 503 GITHUB_APP_NOT_CONFIGURED without a client", async () => {
        getGithubClientMock.mockReturnValue(null);

        const response = await call();

        expect(response.status).toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
        expect(await codeOf(response)).toBe("GITHUB_APP_NOT_CONFIGURED");
    });

    it.each([
        [
            "rate_limited",
            HTTP_STATUS.SERVICE_UNAVAILABLE,
            "GITHUB_RATE_LIMITED",
        ],
        ["unavailable", HTTP_STATUS.BAD_GATEWAY, "GITHUB_UNAVAILABLE"],
    ] as const)(
        "turns a %s GitHub error into %s",
        async (kind, status, code) => {
            readMock.mockRejectedValue(new GithubApiError(kind));

            const response = await call();

            expect(response.status).toBe(status);
            expect(await codeOf(response)).toBe(code);
        }
    );

    it("rethrows an error that does not come from GitHub", async () => {
        readMock.mockRejectedValue(new Error("boom"));

        await expect(call()).rejects.toThrow("boom");
    });
});
