import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { getFirestoreAdmin } = await import("@repo/auth/server");
const { chatWebhookDeliveryRepository } = await import(
    "@/(shared)/repositories/chat-webhook-delivery.repository"
);

const BOARD_ID = `emu-chat-${randomUUID()}`;
const NOW = new Date("2026-12-01T10:00:00.000Z");

afterAll(async () => {
    const snapshot = await getFirestoreAdmin()
        .collection("chatWebhookDelivery")
        .where("boardId", "==", BOARD_ID)
        .get();
    await Promise.all(snapshot.docs.map((doc) => doc.ref.delete()));
});

describe("chatWebhookDeliveryRepository against the emulator", () => {
    it("lets only one of two concurrent sends of the same notice through", async () => {
        const input = {
            boardId: BOARD_ID,
            type: "waiting_input",
            dedupeKey: "r1",
            now: NOW,
        } as const;

        const results = await Promise.all([
            chatWebhookDeliveryRepository.markSent(input),
            chatWebhookDeliveryRepository.markSent(input),
        ]);

        expect(results.sort()).toEqual(["created", "duplicate"]);
    });
});
