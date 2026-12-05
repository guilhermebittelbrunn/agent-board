import { describe, expect, it } from "vitest";
import {
    pushSubscriptionIdOf,
    pushSubscriptionMapper,
    toPushSubscriptionDTO,
} from "@/(shared)/mappers/push-subscription.mapper";

const ID_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const ENDPOINT = "https://fcm.googleapis.com/fcm/send/abc";
const ROW = {
    id: "doc",
    userId: "u1",
    endpoint: ENDPOINT,
    p256dh: "key",
    auth: "secret",
    vapidPublicKey: "vapid",
    browser: "Safari",
    os: "iOS",
    deviceType: "mobile",
    createdAt: { toDate: () => new Date("2026-12-02T12:00:00.000Z") },
    updatedAt: { toDate: () => new Date("2026-12-02T13:00:00.000Z") },
};

describe("pushSubscriptionMapper", () => {
    it("turns the Firestore timestamps into ISO strings", () => {
        const record = pushSubscriptionMapper.toDTO(ROW);

        expect(record.createdAt).toBe("2026-12-02T12:00:00.000Z");
        expect(record.updatedAt).toBe("2026-12-02T13:00:00.000Z");
        expect(record.deviceType).toBe("mobile");
    });

    it("reads an unknown device type or an empty label as null", () => {
        const record = pushSubscriptionMapper.toDTO({
            ...ROW,
            deviceType: "watch",
            browser: "",
        });

        expect(record.deviceType).toBeNull();
        expect(record.browser).toBeNull();
    });

    it("keeps the endpoint, keys and owner out of the public DTO", () => {
        const dto = toPushSubscriptionDTO(pushSubscriptionMapper.toDTO(ROW));

        expect(Object.keys(dto).sort()).toEqual([
            "browser",
            "createdAt",
            "deviceType",
            "id",
            "os",
        ]);
    });

    it("persists only the whitelisted fields", () => {
        const persisted = pushSubscriptionMapper.toPersistence({
            id: "doc",
            userId: "u1",
            endpoint: ENDPOINT,
            extra: "dropped",
        } as never);

        expect(persisted).toEqual({ userId: "u1", endpoint: ENDPOINT });
    });
});

describe("pushSubscriptionIdOf", () => {
    it("is a stable 43-character base64url digest of the endpoint", () => {
        const id = pushSubscriptionIdOf(ENDPOINT);

        expect(id).toBe(pushSubscriptionIdOf(ENDPOINT));
        expect(id).toMatch(ID_PATTERN);
        expect(id).not.toBe(pushSubscriptionIdOf(`${ENDPOINT}x`));
    });

    it("matches the id the browser computes for the same endpoint", () => {
        expect(pushSubscriptionIdOf(ENDPOINT)).toBe(
            "TpvauLvnGJwArrsJIvxJ_kDgBZTEAPPhtdz5ejXHn4U"
        );
    });
});
