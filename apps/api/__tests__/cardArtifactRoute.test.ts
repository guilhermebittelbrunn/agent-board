import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { artifactContentCache } from "@/(shared)/lib/card-artifact-content";
import { GithubApiError } from "@/(shared)/lib/github/github-errors";

const {
    findBySlugMock,
    findInCardMock,
    getGithubClientMock,
    readFileUpToMock,
} = vi.hoisted(() => ({
    findBySlugMock: vi.fn(),
    findInCardMock: vi.fn(),
    getGithubClientMock: vi.fn(),
    readFileUpToMock: vi.fn(),
}));

const BOARD = {
    id: "b1",
    repository: { installationId: 1, owner: "Octo", name: "App" },
};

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
vi.mock("@/(shared)/repositories/card-event.repository", () => ({
    cardEventRepository: {
        findInCard: (...args: unknown[]) => findInCardMock(...args),
    },
}));

const { GET } = await import(
    "@/app/(routes)/boards/[id]/cards/[slug]/artifacts/[eventId]/route"
);

const ONE_MIB = 1_048_576;
const SHA = "3f2a9c1e7b4d5a6f8e9c0b1a2d3e4f5a6b7c8d9e";
const fileEvent = (path = "docs/features/x/analyze/plan.md") => ({
    id: "e1",
    type: "artifact",
    createdAt: "2026-12-08T10:15:00.000Z",
    artifact: { kind: "file", path, commitSha: SHA, summary: null },
});

const call = (query = "") =>
    GET(
        new Request(
            `http://localhost/boards/b1/cards/x/artifacts/e1${query}`
        ) as unknown as NextRequest,
        { params: Promise.resolve({ id: "b1", slug: "x", eventId: "e1" }) }
    );

const codeOf = async (response: Response) =>
    ((await response.json()) as { error: { code: string } }).error.code;

beforeEach(() => {
    for (const mock of [
        findBySlugMock,
        findInCardMock,
        getGithubClientMock,
        readFileUpToMock,
    ]) {
        mock.mockReset();
    }
    artifactContentCache.clear();
    findBySlugMock.mockResolvedValue({ id: "c1" });
    findInCardMock.mockResolvedValue(fileEvent());
    getGithubClientMock.mockReturnValue({ readFileUpTo: readFileUpToMock });
    readFileUpToMock.mockResolvedValue({
        sha: "blob",
        size: 7,
        content: "# Plan\n",
    });
});

describe("GET artifact content", () => {
    it("reads the recorded path at the recorded commit in the board repository", async () => {
        const response = await call();

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(await response.json()).toEqual({
            data: {
                eventId: "e1",
                path: "docs/features/x/analyze/plan.md",
                commitSha: SHA,
                attachedAt: "2026-12-08T10:15:00.000Z",
                kind: "markdown",
                size: 7,
                content: "# Plan\n",
            },
        });
        expect(findInCardMock).toHaveBeenCalledWith("c1", "e1");
        expect(readFileUpToMock).toHaveBeenCalledWith(
            BOARD.repository,
            "docs/features/x/analyze/plan.md",
            SHA,
            ONE_MIB
        );
    });

    it("reads a followed path at the same commit", async () => {
        const response = await call("?path=specs/README.md");

        expect((await response.json()).data.path).toBe("specs/README.md");
        expect(readFileUpToMock).toHaveBeenCalledWith(
            BOARD.repository,
            "specs/README.md",
            SHA,
            ONE_MIB
        );
    });

    it("reads an html file as html", async () => {
        findInCardMock.mockResolvedValue(fileEvent("screens/home.html"));

        expect((await (await call()).json()).data.kind).toBe("html");
    });

    it("refuses a path that leaves the repository", async () => {
        const response = await call("?path=../x.md");

        expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
        expect(await codeOf(response)).toBe("VALIDATION_FAILED");
        expect(readFileUpToMock).not.toHaveBeenCalled();
    });

    it("answers CARD_NOT_FOUND for an unknown card", async () => {
        findBySlugMock.mockResolvedValue(null);

        const response = await call();

        expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
        expect(await codeOf(response)).toBe("CARD_NOT_FOUND");
    });

    it.each([
        ["an event of another card", null],
        [
            "an image artifact",
            {
                id: "e1",
                type: "artifact",
                createdAt: "",
                artifact: { kind: "image" },
            },
        ],
        ["an event that is not an artifact", { id: "e1", type: "update" }],
    ])("answers ARTIFACT_NOT_FOUND for %s", async (_label, event) => {
        findInCardMock.mockResolvedValue(event);

        const response = await call();

        expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
        expect(await codeOf(response)).toBe("ARTIFACT_NOT_FOUND");
    });

    it("answers ARTIFACT_NOT_FOUND when the file is not at that commit", async () => {
        readFileUpToMock.mockResolvedValue(null);

        expect(await codeOf(await call())).toBe("ARTIFACT_NOT_FOUND");
    });

    it("answers ARTIFACT_TOO_LARGE when the body was withheld", async () => {
        readFileUpToMock.mockResolvedValue({
            sha: "blob",
            size: 2_000_000,
            content: null,
        });

        const response = await call();

        expect(response.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
        expect(await codeOf(response)).toBe("ARTIFACT_TOO_LARGE");
    });

    it("refuses a type without preview before asking GitHub", async () => {
        findInCardMock.mockResolvedValue(fileEvent("docs/features/x/a.zip"));

        const response = await call();

        expect(response.status).toBe(HTTP_STATUS.UNPROCESSABLE_ENTITY);
        expect(await codeOf(response)).toBe("ARTIFACT_TYPE_NOT_PREVIEWABLE");
        expect(readFileUpToMock).not.toHaveBeenCalled();
    });

    it("answers GITHUB_APP_NOT_CONFIGURED without a client", async () => {
        getGithubClientMock.mockReturnValue(null);

        expect(await codeOf(await call())).toBe("GITHUB_APP_NOT_CONFIGURED");
    });

    it("turns a GitHub rate limit into 503", async () => {
        readFileUpToMock.mockRejectedValue(new GithubApiError("rate_limited"));

        const response = await call();

        expect(response.status).toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
        expect(await codeOf(response)).toBe("GITHUB_RATE_LIMITED");
    });

    it("reads the same commit and path once", async () => {
        await call();
        await call();

        expect(readFileUpToMock).toHaveBeenCalledTimes(1);
    });
});
