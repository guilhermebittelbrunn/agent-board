import { beforeEach, describe, expect, it, vi } from "vitest";

const { fake } = await vi.hoisted(async () => {
    const { createFakeFirestore } = await import("./fakeFirestore");
    return { fake: createFakeFirestore() };
});

vi.mock("@/(shared)/infra/database", () => ({ default: fake.db }));
vi.mock("server-only", () => ({}));

const { pushSubscriptionRepository } = await import(
    "@/(shared)/repositories/push-subscription.repository"
);

const FIRST = new Date("2026-12-01T12:00:00.000Z");
const LATER = new Date("2026-12-02T12:00:00.000Z");
const INPUT = {
    userId: "u1",
    endpoint: "https://fcm.googleapis.com/fcm/send/abc",
    p256dh: "p",
    auth: "a",
    vapidPublicKey: "v",
    browser: "Chrome",
    os: "Android",
    deviceType: "mobile" as const,
};

beforeEach(() => {
    fake.reset();
});

describe("pushSubscriptionRepository", () => {
    it("subscribing again overwrites the document and keeps the first creation date", async () => {
        await pushSubscriptionRepository.upsert("doc", INPUT, FIRST);
        const again = await pushSubscriptionRepository.upsert(
            "doc",
            { ...INPUT, userId: "u2" },
            LATER
        );

        expect(again.userId).toBe("u2");
        expect(again.createdAt).toBe(FIRST.toISOString());
        expect(again.updatedAt).toBe(LATER.toISOString());
        expect(fake.documents.size).toBe(1);
    });

    it("lists by person and by a set of people", async () => {
        await pushSubscriptionRepository.upsert("a", INPUT, FIRST);
        await pushSubscriptionRepository.upsert(
            "b",
            { ...INPUT, userId: "u2" },
            FIRST
        );
        await pushSubscriptionRepository.upsert(
            "c",
            { ...INPUT, userId: "u3" },
            FIRST
        );

        const own = await pushSubscriptionRepository.listByUser("u1");
        const several = await pushSubscriptionRepository.listByUsers([
            "u1",
            "u2",
        ]);

        expect(own.map((item) => item.id)).toEqual(["a"]);
        expect(several.map((item) => item.id).sort()).toEqual(["a", "b"]);
    });

    it("deletes for real, only for the owner", async () => {
        await pushSubscriptionRepository.upsert("a", INPUT, FIRST);

        await expect(
            pushSubscriptionRepository.deleteOwned("a", "u2")
        ).resolves.toBe(false);
        expect(fake.documents.has("pushSubscription/a")).toBe(true);
        await expect(
            pushSubscriptionRepository.deleteOwned("a", "u1")
        ).resolves.toBe(true);
        expect(fake.documents.has("pushSubscription/a")).toBe(false);
    });

    it("reads an invalid id as missing without touching Firestore", async () => {
        await expect(
            pushSubscriptionRepository.deleteOwned("a/b", "u1")
        ).resolves.toBe(false);
        expect(fake.reads).toEqual([]);
    });

    it("deletes many in one batch", async () => {
        await pushSubscriptionRepository.upsert("a", INPUT, FIRST);
        await pushSubscriptionRepository.upsert("b", INPUT, FIRST);

        await pushSubscriptionRepository.deleteMany(["a", "b"]);

        expect(fake.documents.size).toBe(0);
    });
});
