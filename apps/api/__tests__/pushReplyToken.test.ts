import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/(shared)/repositories/run.repository", () => ({
    runRepository: {},
}));

const { hashRunSecret } = await import(
    "@/(shared)/lib/agent-contract/run-token"
);
const { mintPushReplySecret, pushReplyTokenOf } = await import(
    "@/(shared)/lib/push-reply/push-reply-token"
);
const { parsePushReplyToken } = await import(
    "@/(shared)/lib/push-reply/push-reply-token-format"
);

const SECRET_LENGTH = 43;
const SECRET = "a".repeat(SECRET_LENGTH);
const SECRET_PATTERN = /^[A-Za-z0-9_-]{43}$/;

describe("push reply token", () => {
    it("mints a 43-character secret and stores only its hash", () => {
        const { secret, secretHash } = mintPushReplySecret();

        expect(secret).toMatch(SECRET_PATTERN);
        expect(secretHash).toBe(hashRunSecret(secret));
        expect(secretHash).not.toContain(secret);
    });

    it("round-trips through the parser", () => {
        const token = pushReplyTokenOf("doc123", SECRET);

        expect(token).toBe(`kbp_doc123_${SECRET}`);
        expect(parsePushReplyToken(token)).toEqual({
            id: "doc123",
            secret: SECRET,
        });
    });

    it.each([
        ["another prefix", `kbr_doc123_${SECRET}`],
        ["a short secret", `kbp_doc123_${"a".repeat(SECRET_LENGTH - 1)}`],
        ["a long secret", `kbp_doc123_${"a".repeat(SECRET_LENGTH + 1)}`],
        ["no id", `kbp__${SECRET}`],
        ["an id with a slash", `kbp_do/c_${SECRET}`],
        ["a trailing space", `kbp_doc123_${SECRET} `],
        ["an empty string", ""],
    ])("refuses %s", (_name, token) => {
        expect(parsePushReplyToken(token)).toBeNull();
    });
});
