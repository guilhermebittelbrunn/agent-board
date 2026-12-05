import { createECDH, randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WebPushKeys } from "@/(shared)/lib/web-push/web-push-config";
import { sendWebPush } from "@/(shared)/lib/web-push/web-push-send";

const AUTH_BYTES = 16;

const sender = createECDH("prime256v1");
sender.generateKeys();
const KEYS: WebPushKeys = {
    privateKey: sender.getPrivateKey(),
    publicKey: sender.getPublicKey().toString("base64url"),
    subject: "mailto:ops@example.dev",
};
const receiver = createECDH("prime256v1");
receiver.generateKeys();
const TARGET = {
    endpoint: "https://fcm.googleapis.com/fcm/send/abc",
    p256dh: receiver.getPublicKey().toString("base64url"),
    auth: randomBytes(AUTH_BYTES).toString("base64url"),
};
const MIN_BODY_BYTES = 86;
const CREATED = 201;
const NOT_FOUND = 404;
const GONE = 410;
const TOO_MANY_REQUESTS = 429;
const SERVER_ERROR = 500;
const VAPID_HEADER = /^vapid t=.+, k=.+$/;
const NOW = new Date("2026-12-02T12:00:00.000Z");
const fetchMock = vi.fn();

beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
    vi.unstubAllGlobals();
});

const send = () => sendWebPush(TARGET, '{"title":"x"}', KEYS, NOW);

describe("sendWebPush", () => {
    it("posts the encrypted payload to the endpoint with the push headers", async () => {
        fetchMock.mockResolvedValue(new Response(null, { status: CREATED }));

        await expect(send()).resolves.toBe("delivered");

        const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
        const headers = init.headers as Record<string, string>;
        expect(url).toBe(TARGET.endpoint);
        expect(init.method).toBe("POST");
        expect(headers["Content-Encoding"]).toBe("aes128gcm");
        expect(headers.TTL).toBe("86400");
        expect(headers.Urgency).toBe("high");
        expect(headers.Authorization).toMatch(VAPID_HEADER);
        expect((init.body as Uint8Array).byteLength).toBeGreaterThan(
            MIN_BODY_BYTES
        );
        expect(init.signal).toBeInstanceOf(AbortSignal);
    });

    it("reads 404 and 410 as a subscription that is gone", async () => {
        for (const status of [NOT_FOUND, GONE]) {
            fetchMock.mockResolvedValueOnce(new Response(null, { status }));
            await expect(send()).resolves.toBe("gone");
        }
    });

    it("reads 429, 5xx and a network failure as a failed attempt, not as gone", async () => {
        fetchMock
            .mockResolvedValueOnce(
                new Response(null, { status: TOO_MANY_REQUESTS })
            )
            .mockResolvedValueOnce(new Response(null, { status: SERVER_ERROR }))
            .mockRejectedValueOnce(new DOMException("timeout", "TimeoutError"));

        await expect(send()).resolves.toBe("failed");
        await expect(send()).resolves.toBe("failed");
        await expect(send()).resolves.toBe("failed");
    });
});
