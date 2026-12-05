import { createECDH, randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { isAllowedPushEndpoint } from "@/(shared)/lib/web-push/push-endpoint";
import { parseCreatePushSubscription } from "@/(shared)/validation/push-subscription.schema";

const AUTH_BYTES = 16;

const receiver = createECDH("prime256v1");
receiver.generateKeys();
const KEYS = {
    p256dh: receiver.getPublicKey().toString("base64url"),
    auth: randomBytes(AUTH_BYTES).toString("base64url"),
};
const MAX_ENDPOINT_LENGTH = 2048;
const SHORT_AUTH_BYTES = 15;
const POINT_BYTES = 64;
const COMPRESSED_POINT_PREFIX = 0x02;
const SLICE_CHARS = 4;

const bodyOf = (endpoint: string, keys: Record<string, string> = KEYS) => ({
    endpoint,
    keys,
});

async function codeOf(body: unknown): Promise<string | null> {
    const parsed = parseCreatePushSubscription(body);
    if (parsed.ok) {
        return null;
    }
    const json = (await parsed.response.json()) as { error: { code: string } };
    return json.error.code;
}

describe("parseCreatePushSubscription", () => {
    it.each([
        "https://fcm.googleapis.com/fcm/send/abc",
        "https://updates.push.services.mozilla.com/wpush/v2/abc",
        "https://web.push.apple.com/abc",
        "https://wns2-par02p.notify.windows.com/w/?token=abc",
    ])("accepts %s", async (endpoint) => {
        expect(await codeOf(bodyOf(endpoint))).toBeNull();
    });

    it.each([
        "http://fcm.googleapis.com/fcm/send/abc",
        "https://example.com/push",
        "https://fcm.googleapis.com.evil.dev/abc",
        "https://evilpush.apple.com.dev/abc",
        "https://push.apple.com/abc",
        "https://fcm.googleapis.com:8443/abc",
        "not a url",
    ])("refuses %s with PUSH_ENDPOINT_NOT_ALLOWED", async (endpoint) => {
        expect(await codeOf(bodyOf(endpoint))).toBe(
            "PUSH_ENDPOINT_NOT_ALLOWED"
        );
    });

    it("refuses an endpoint longer than 2048 characters", async () => {
        const endpoint = `https://fcm.googleapis.com/${"a".repeat(MAX_ENDPOINT_LENGTH)}`;

        expect(await codeOf(bodyOf(endpoint))).toBe(
            "PUSH_ENDPOINT_NOT_ALLOWED"
        );
    });

    it("refuses keys of the wrong size or shape with VALIDATION_FAILED", async () => {
        const endpoint = "https://fcm.googleapis.com/fcm/send/abc";
        const compressed = Buffer.concat([
            Buffer.from([COMPRESSED_POINT_PREFIX]),
            randomBytes(POINT_BYTES),
        ]).toString("base64url");

        for (const keys of [
            { p256dh: KEYS.p256dh.slice(0, -SLICE_CHARS), auth: KEYS.auth },
            {
                p256dh: KEYS.p256dh,
                auth: randomBytes(SHORT_AUTH_BYTES).toString("base64url"),
            },
            { p256dh: compressed, auth: KEYS.auth },
            { p256dh: "***", auth: KEYS.auth },
        ]) {
            expect(await codeOf(bodyOf(endpoint, keys))).toBe(
                "VALIDATION_FAILED"
            );
        }
        expect(await codeOf({ endpoint })).toBe("VALIDATION_FAILED");
        expect(await codeOf(null)).toBe("VALIDATION_FAILED");
    });

    it("drops extra fields", () => {
        const parsed = parseCreatePushSubscription({
            ...bodyOf("https://fcm.googleapis.com/fcm/send/abc"),
            userId: "someone-else",
        });

        expect(parsed.ok && Object.keys(parsed.value)).toEqual([
            "endpoint",
            "keys",
        ]);
    });
});

describe("isAllowedPushEndpoint", () => {
    it("refuses what is not a URL", () => {
        expect(isAllowedPushEndpoint("")).toBe(false);
    });
});
