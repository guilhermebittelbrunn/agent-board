import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { getFirestoreAdmin } = await import("@repo/auth/server");
const { WEBHOOK_DELIVERY_RETENTION_DAYS, webhookDeliveryRepository } =
    await import("@/(shared)/repositories/webhook-delivery.repository");

const PREFIX = `emu-webhook-delivery-${randomUUID()}`;
const FIRST_WRITE = new Date("2026-12-02T05:00:00.000Z");
const SECOND_WRITE = new Date("2026-12-02T06:00:00.000Z");
const MS_PER_DAY = 86_400_000;
const RETENTION_MS = WEBHOOK_DELIVERY_RETENTION_DAYS * MS_PER_DAY;

const db = () => getFirestoreAdmin();
const usedIds: string[] = [];
const deliveryId = (name: string) => {
    const id = `${PREFIX}-${name}`;
    usedIds.push(id);
    return id;
};

afterAll(async () => {
    await Promise.all(
        usedIds.map((id) => db().collection("webhookDelivery").doc(id).delete())
    );
});

describe("webhookDeliveryRepository against the emulator", () => {
    it("answers duplicate on a second write and keeps the first one's dates", async () => {
        const id = deliveryId("repeat");

        expect(await webhookDeliveryRepository.isProcessed(id)).toBe(false);
        await expect(
            webhookDeliveryRepository.markProcessed({
                id,
                event: "issue_comment",
                now: FIRST_WRITE,
            })
        ).resolves.toBe("created");
        await expect(
            webhookDeliveryRepository.markProcessed({
                id,
                event: "pull_request",
                now: SECOND_WRITE,
            })
        ).resolves.toBe("duplicate");

        expect(await webhookDeliveryRepository.isProcessed(id)).toBe(true);
        const stored = (
            await db().collection("webhookDelivery").doc(id).get()
        ).data();
        expect(stored?.event).toBe("issue_comment");
        expect(stored?.createdAt.toDate()).toEqual(FIRST_WRITE);
        expect(stored?.expiresAt.toDate()).toEqual(
            new Date(FIRST_WRITE.getTime() + RETENTION_MS)
        );
        expect(stored?.deletedAt).toBeNull();
    });

    it("lets exactly one of two simultaneous writes of the same delivery create it", async () => {
        const id = deliveryId("race");

        const results = await Promise.all([
            webhookDeliveryRepository.markProcessed({
                id,
                event: "issue_comment",
                now: FIRST_WRITE,
            }),
            webhookDeliveryRepository.markProcessed({
                id,
                event: "issue_comment",
                now: SECOND_WRITE,
            }),
        ]);

        expect([...results].sort()).toEqual(["created", "duplicate"]);
    });
});
