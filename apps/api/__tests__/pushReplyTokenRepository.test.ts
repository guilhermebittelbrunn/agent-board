import { PUSH_REPLY_TTL_MS } from "@repo/kanban-contract";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { fake } = await vi.hoisted(async () => {
    const { createFakeFirestore } = await import("./fakeFirestore");
    return { fake: createFakeFirestore() };
});

vi.mock("@/(shared)/infra/database", () => ({ default: fake.db }));
vi.mock("server-only", () => ({}));

const { pushReplyTokenRepository } = await import(
    "@/(shared)/repositories/push-reply-token.repository"
);

const NOW = new Date("2026-12-16T12:00:00.000Z");
const INPUT = {
    userId: "u1",
    boardId: "b1",
    cardId: "b1__login",
    questionEventId: "q1",
    option: 1,
};

const SECRET_LENGTH = 43;
const TOKEN_PATTERN = /^kbp_.+_[A-Za-z0-9_-]{43}$/;
const HASH_PATTERN = /^[0-9a-f]{64}$/;

/** The fake Firestore hands out ids with a hyphen, which the real ones never have, so the token is split by hand. */
async function issued() {
    const token = await pushReplyTokenRepository.issue(INPUT, NOW);
    const parsed = {
        id: token.slice("kbp_".length, -(SECRET_LENGTH + 1)),
        secret: token.slice(-SECRET_LENGTH),
    };
    return { token, parsed };
}

beforeEach(() => {
    fake.reset();
});

describe("pushReplyTokenRepository", () => {
    it("stores the hash and a 24-hour expiry, never the secret", async () => {
        const { token, parsed } = await issued();

        expect(token).toMatch(TOKEN_PATTERN);
        const stored = fake.documents.get(`pushReplyToken/${parsed.id}`);
        expect(stored).toMatchObject({ ...INPUT, usedAt: null });
        expect((stored?.expiresAt as Date).getTime()).toBe(
            NOW.getTime() + PUSH_REPLY_TTL_MS
        );
        expect(JSON.stringify(stored)).not.toContain(parsed.secret);
        expect(stored?.secretHash).toMatch(HASH_PATTERN);
    });

    it("spends a valid token once and answers what it is bound to", async () => {
        const { parsed } = await issued();

        const first = await pushReplyTokenRepository.consume(parsed, NOW);
        const second = await pushReplyTokenRepository.consume(parsed, NOW);

        expect(first).toMatchObject({ ok: true, record: INPUT });
        expect(second).toEqual({ ok: false, code: "PUSH_REPLY_TOKEN_USED" });
    });

    it("refuses a wrong secret and an unknown id as invalid, without spending the token", async () => {
        const { parsed } = await issued();

        await expect(
            pushReplyTokenRepository.consume(
                { ...parsed, secret: "b".repeat(SECRET_LENGTH) },
                NOW
            )
        ).resolves.toEqual({ ok: false, code: "PUSH_REPLY_TOKEN_INVALID" });
        await expect(
            pushReplyTokenRepository.consume({ ...parsed, id: "nope" }, NOW)
        ).resolves.toEqual({ ok: false, code: "PUSH_REPLY_TOKEN_INVALID" });
        await expect(
            pushReplyTokenRepository.consume(parsed, NOW)
        ).resolves.toMatchObject({ ok: true });
    });

    it("refuses an expired token, at the instant it expires and after", async () => {
        const { parsed } = await issued();
        const expiry = NOW.getTime() + PUSH_REPLY_TTL_MS;

        await expect(
            pushReplyTokenRepository.consume(parsed, new Date(expiry))
        ).resolves.toEqual({ ok: false, code: "PUSH_REPLY_TOKEN_EXPIRED" });
        await expect(
            pushReplyTokenRepository.consume(parsed, new Date(expiry - 1))
        ).resolves.toMatchObject({ ok: true });
    });
});
