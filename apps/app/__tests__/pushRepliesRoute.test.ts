// @vitest-environment node
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { acceptMock, clientMock } = vi.hoisted(() => ({
    acceptMock: vi.fn(),
    clientMock: vi.fn(),
}));

vi.mock("@repo/sdk/src/client/index", () => ({
    Client: class {
        pushReply = { accept: acceptMock };
        constructor(config: unknown) {
            clientMock(config);
        }
    },
}));

const { POST } = await import("@/app/api/push-replies/route");

const post = (body: unknown) =>
    POST(
        new Request("http://app.test/api/push-replies", {
            method: "POST",
            body: typeof body === "string" ? body : JSON.stringify(body),
        })
    );

const codeOf = async (response: Response) =>
    ((await response.json()) as { error: { code: string } }).error.code;

beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://api.test");
});

afterEach(() => {
    vi.unstubAllEnvs();
});

const RELAYED_TOKEN = ["opaque", "relay", "value"].join("-");

describe("POST /api/push-replies", () => {
    it("relays the token to the API with no authorization and returns its data", async () => {
        acceptMock.mockResolvedValue({ boardId: "b1", cardSlug: "login" });

        const response = await post({ token: RELAYED_TOKEN });

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect(await response.json()).toEqual({
            data: { boardId: "b1", cardSlug: "login" },
        });
        expect(acceptMock).toHaveBeenCalledWith({ token: RELAYED_TOKEN });
        expect(clientMock).toHaveBeenCalledWith({
            url: "http://api.test",
            project: "app",
        });
    });

    it("passes through the status and code the API refused with", async () => {
        acceptMock.mockRejectedValue({
            response: {
                status: HTTP_STATUS.CONFLICT,
                data: { error: { code: "PUSH_REPLY_TOKEN_USED" } },
            },
        });

        const response = await post({ token: RELAYED_TOKEN });

        expect(response.status).toBe(HTTP_STATUS.CONFLICT);
        expect(await codeOf(response)).toBe("PUSH_REPLY_TOKEN_USED");
    });

    it("answers 502 PUSH_REPLY_UNAVAILABLE when the API cannot be reached", async () => {
        acceptMock.mockRejectedValue(new Error("ECONNREFUSED"));

        const response = await post({ token: RELAYED_TOKEN });

        expect(response.status).toBe(HTTP_STATUS.BAD_GATEWAY);
        expect(await codeOf(response)).toBe("PUSH_REPLY_UNAVAILABLE");
    });

    it("answers 503 PUSH_REPLY_UNAVAILABLE without the API address, and calls nothing", async () => {
        vi.stubEnv("NEXT_PUBLIC_API_URL", "");

        const response = await post({ token: RELAYED_TOKEN });

        expect(response.status).toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
        expect(await codeOf(response)).toBe("PUSH_REPLY_UNAVAILABLE");
        expect(acceptMock).not.toHaveBeenCalled();
    });

    it.each([
        ["a body that is not JSON", "{"],
        ["no token", {}],
        ["a token that is not text", { token: 1 }],
    ])("answers 400 for %s", async (_name, body) => {
        const response = await post(body);

        expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
        expect(await codeOf(response)).toBe("VALIDATION_FAILED");
        expect(acceptMock).not.toHaveBeenCalled();
    });
});
