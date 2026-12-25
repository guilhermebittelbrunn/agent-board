import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sealSecret } from "@/(shared)/lib/credentials/secret-box";

const { fake } = await vi.hoisted(async () => {
    const { createFakeFirestore } = await import("./fakeFirestore");
    return { fake: createFakeFirestore() };
});
const { sent, markSentMock } = vi.hoisted(() => ({
    sent: new Set<string>(),
    markSentMock: vi.fn(),
}));

vi.mock("@/(shared)/infra/database", () => ({ default: fake.db }));
// The fake Firestore takes a repeated id, so the refusal is reproduced here.
vi.mock("@/(shared)/repositories/chat-webhook-delivery.repository", () => ({
    chatWebhookDeliveryRepository: { markSent: markSentMock },
}));

const { sendChatNotices } = await import(
    "@/(shared)/lib/chat-webhook/chat-notices"
);

const KEY_BYTES = 32;
const ACCEPTED = 204;
const NOT_FOUND = 404;
const TOO_MANY = 429;
const KEY = Buffer.alloc(KEY_BYTES, "k");
const URL_WITH_TOKEN = "https://discord.com/api/webhooks/1/fake-token";
const NOW = new Date("2026-12-01T10:00:00.000Z");

const notice = (
    type: "waiting_input" | "stage_finished",
    dedupeKey = "r1"
) => ({
    type,
    dedupeKey,
    params: { boardId: "b1", boardName: "agent-board", cardTitle: "Login" },
});

function seedWebhook(overrides: Record<string, unknown> = {}) {
    fake.seed("chatWebhook/b1", {
        boardId: "b1",
        sealed: sealSecret(KEY, URL_WITH_TOKEN, "chatWebhook:b1"),
        events: ["waiting_input"],
        lastError: null,
        createdAt: NOW,
        updatedAt: NOW,
        deletedAt: null,
        ...overrides,
    });
}

const stored = () => fake.documents.get("chatWebhook/b1");
const fetchMock = vi.fn();
const answer = (status: number) =>
    fetchMock.mockImplementation(() =>
        Promise.resolve(new Response(null, { status }))
    );

beforeEach(() => {
    fake.reset();
    sent.clear();
    fetchMock.mockReset();
    answer(ACCEPTED);
    markSentMock.mockReset();
    markSentMock.mockImplementation(({ boardId, type, dedupeKey }) => {
        const id = `${boardId}_${type}_${dedupeKey}`;
        const known = sent.has(id);
        sent.add(id);
        return Promise.resolve(known ? "duplicate" : "created");
    });
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("CREDENTIALS_ENCRYPTION_KEY", KEY.toString("base64"));
    vi.spyOn(console, "log").mockImplementation(vi.fn());
    vi.spyOn(console, "warn").mockImplementation(vi.fn());
    vi.spyOn(console, "error").mockImplementation(vi.fn());
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
});

describe("sendChatNotices", () => {
    it("sends one message per checked notice and nothing for the others", async () => {
        seedWebhook();

        await sendChatNotices(
            "b1",
            [notice("waiting_input"), notice("stage_finished")],
            NOW
        );

        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(markSentMock).toHaveBeenCalledTimes(1);
        expect(fake.writes).toEqual([]);
    });

    it("does not send the same notice twice, even after a refusal", async () => {
        seedWebhook();
        answer(NOT_FOUND);

        await sendChatNotices("b1", [notice("waiting_input")], NOW);
        await sendChatNotices("b1", [notice("waiting_input")], NOW);

        expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it("records the failure and a later accepted send clears it", async () => {
        seedWebhook();
        answer(TOO_MANY);
        await sendChatNotices("b1", [notice("waiting_input")], NOW);
        expect(stored()?.lastError).toEqual({
            at: NOW,
            reason: "http",
            status: TOO_MANY,
        });

        answer(ACCEPTED);
        await sendChatNotices("b1", [notice("waiting_input", "r2")], NOW);
        expect(stored()?.lastError).toBeNull();
    });

    it("records a URL the key no longer opens without marking the notice as sent", async () => {
        seedWebhook({ sealed: "v1.broken.broken.broken" });

        await sendChatNotices("b1", [notice("waiting_input")], NOW);

        expect(fetchMock).not.toHaveBeenCalled();
        expect(markSentMock).not.toHaveBeenCalled();
        expect(stored()?.lastError).toMatchObject({
            reason: "secret_unreadable",
            status: null,
        });
    });

    it.each([
        ["no webhook", vi.fn()],
        ["a removed one", () => seedWebhook({ sealed: null, deletedAt: NOW })],
    ])("sends nothing with %s", async (_case, seed) => {
        seed();

        await sendChatNotices("b1", [notice("waiting_input")], NOW);

        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("sends nothing and records nothing without the key", async () => {
        seedWebhook();
        vi.stubEnv("CREDENTIALS_ENCRYPTION_KEY", "invalid");

        await sendChatNotices("b1", [notice("waiting_input")], NOW);

        expect(fetchMock).not.toHaveBeenCalled();
        expect(fake.writes).toEqual([]);
    });

    it("never throws", async () => {
        seedWebhook();
        markSentMock.mockRejectedValue(new Error("firestore down"));

        await expect(
            sendChatNotices("b1", [notice("waiting_input")], NOW)
        ).resolves.toBeUndefined();
    });
});
