import { beforeEach, describe, expect, it, vi } from "vitest";
import { openSecret } from "@/(shared)/lib/credentials/secret-box";

const { fake } = await vi.hoisted(async () => {
    const { createFakeFirestore } = await import("./fakeFirestore");
    return { fake: createFakeFirestore() };
});

vi.mock("@/(shared)/infra/database", () => ({ default: fake.db }));

const { chatWebhookRepository } = await import(
    "@/(shared)/repositories/chat-webhook.repository"
);

const KEY_BYTES = 32;
const KEY = Buffer.alloc(KEY_BYTES, "k");
const FIRST = new Date("2026-12-01T10:00:00.000Z");
const LATER = new Date("2026-12-02T10:00:00.000Z");
const URL_A = "https://discord.com/api/webhooks/1/fake-a";
const URL_B = "https://discord.com/api/webhooks/2/fake-b";
const FAILURE = { reason: "http", status: 404 } as const;

const stored = () => fake.documents.get("chatWebhook/b1");
const sealedNow = () => String(stored()?.sealed);
const save = (value: string | null, events = ["waiting_input"], now = FIRST) =>
    chatWebhookRepository.save({
        boardId: "b1",
        events: events as never,
        url: value === null ? null : { value, key: KEY },
        now,
    });
const fail = (sealed: string) =>
    chatWebhookRepository.recordDelivery({
        boardId: "b1",
        sealed,
        failure: FAILURE,
        now: LATER,
    });

beforeEach(() => {
    fake.reset();
});

describe("chatWebhookRepository", () => {
    it("seals the URL bound to the board", async () => {
        const saved = await save(URL_A);

        expect(saved?.change).toBe("created");
        expect(JSON.stringify(stored())).not.toContain("fake-a");
        expect(sealedNow().startsWith("v1.")).toBe(true);
        expect(openSecret(KEY, sealedNow(), "chatWebhook:b1")).toBe(URL_A);
        expect(openSecret(KEY, sealedNow(), "chatWebhook:b2")).toBeNull();
    });

    it("replaces the URL and forgets the error of the old one", async () => {
        await save(URL_A);
        await fail(sealedNow());

        const saved = await save(URL_B, ["waiting_input"], LATER);

        expect(saved?.change).toBe("replaced");
        expect(saved?.webhook.lastError).toBeNull();
        expect(saved?.webhook.createdAt).toBe(FIRST.toISOString());
    });

    it("changes only the events, keeping URL and error", async () => {
        await save(URL_A);
        await fail(sealedNow());
        const sealed = sealedNow();

        const saved = await save(null, ["pr_opened"], LATER);

        expect(saved?.change).toBe("events");
        expect(saved?.webhook.events).toEqual(["pr_opened"]);
        expect(saved?.webhook.lastError).toMatchObject(FAILURE);
        expect(sealedNow()).toBe(sealed);
    });

    it("writes nothing when the events are the same", async () => {
        await save(URL_A, ["waiting_input", "pr_opened"]);
        const writes = fake.writes.length;

        const saved = await save(null, ["pr_opened", "waiting_input"], LATER);

        expect(saved?.change).toBeNull();
        expect(fake.writes).toHaveLength(writes);
    });

    it("has no URL to keep before the first save or after a removal", async () => {
        await expect(save(null)).resolves.toBeNull();

        await save(URL_A);
        await expect(chatWebhookRepository.remove("b1", LATER)).resolves.toBe(
            true
        );

        expect(stored()).toMatchObject({ sealed: null, deletedAt: LATER });
        await expect(save(null)).resolves.toBeNull();
        await expect(chatWebhookRepository.findById("b1")).resolves.toBeNull();
        await expect(chatWebhookRepository.remove("b1", LATER)).resolves.toBe(
            false
        );
        await expect(save(URL_B)).resolves.toMatchObject({
            change: "created",
        });
    });

    it("ignores the result of a send that used a URL no longer saved", async () => {
        await save(URL_A);
        const old = sealedNow();
        await save(URL_B);

        await fail(old);

        expect(stored()?.lastError).toBeNull();
    });
});
