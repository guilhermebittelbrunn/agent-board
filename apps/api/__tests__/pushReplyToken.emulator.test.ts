import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { getFirestoreAdmin } = await import("@repo/auth/server");
const { pushReplyTokenRepository } = await import(
    "@/(shared)/repositories/push-reply-token.repository"
);
const { parsePushReplyToken } = await import(
    "@/(shared)/lib/push-reply/push-reply-token-format"
);

const NOW = new Date();
const CLICKS = 8;
const SHA256_HEX = /^[0-9a-f]{64}$/;
const created: string[] = [];

afterAll(async () => {
    const db = getFirestoreAdmin();
    await Promise.all(
        created.map((id) => db.collection("pushReplyToken").doc(id).delete())
    );
});

describe("pushReplyTokenRepository against the emulator", () => {
    it("lets exactly one of several simultaneous clicks spend the token", async () => {
        const token = await pushReplyTokenRepository.issue(
            {
                userId: "emu-user",
                boardId: "emu-board",
                cardId: "emu-board__login",
                questionEventId: "emu-question",
                option: 0,
            },
            NOW
        );
        const parsed = parsePushReplyToken(token);
        if (parsed === null) {
            throw new Error("token did not parse");
        }
        created.push(parsed.id);

        const results = await Promise.all(
            Array.from({ length: CLICKS }, () =>
                pushReplyTokenRepository.consume(parsed, NOW)
            )
        );

        expect(results.filter((result) => result.ok)).toHaveLength(1);
        expect(
            results.filter(
                (result) =>
                    !result.ok && result.code === "PUSH_REPLY_TOKEN_USED"
            )
        ).toHaveLength(CLICKS - 1);
    });
    it("stores the expiry and the use as Timestamps and only the hash of the secret", async () => {
        const token = await pushReplyTokenRepository.issue(
            {
                userId: "emu-user",
                boardId: "emu-board",
                cardId: "emu-board__login",
                questionEventId: "emu-question",
                option: 0,
            },
            NOW
        );
        const parsed = parsePushReplyToken(token);
        if (parsed === null) {
            throw new Error("token did not parse");
        }
        created.push(parsed.id);
        await pushReplyTokenRepository.consume(parsed, NOW);

        const snapshot = await getFirestoreAdmin()
            .collection("pushReplyToken")
            .doc(parsed.id)
            .get();
        const data = snapshot.data() ?? {};

        expect(data.expiresAt?.toDate).toBeTypeOf("function");
        expect(data.usedAt?.toDate).toBeTypeOf("function");
        expect(data.secretHash).toMatch(SHA256_HEX);
        expect(JSON.stringify(data)).not.toContain(parsed.secret);
    });
});
