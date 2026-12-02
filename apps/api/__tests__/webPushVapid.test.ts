import { createECDH, createPublicKey, verify } from "node:crypto";
import { describe, expect, it } from "vitest";
import type { WebPushKeys } from "@/(shared)/lib/web-push/web-push-config";
import { vapidAuthorization } from "@/(shared)/lib/web-push/web-push-crypto";

const ecdh = createECDH("prime256v1");
ecdh.generateKeys();
const KEYS: WebPushKeys = {
    privateKey: ecdh.getPrivateKey(),
    publicKey: ecdh.getPublicKey().toString("base64url"),
    subject: "mailto:ops@example.dev",
};
const NOW = new Date("2026-12-02T12:00:00.000Z");
const ENDPOINT = "https://fcm.googleapis.com/fcm/send/abc";
const SIGNATURE_BYTES = 64;
const X_END = 33;
const VAPID_HEADER = /^vapid t=(\S+)\.(\S+)\.(\S+), k=(\S+)$/;
const MS_PER_SECOND = 1000;
const SECONDS_PER_DAY = 86_400;

function parse(header: string) {
    const match = VAPID_HEADER.exec(header);
    if (!match) {
        throw new Error("not a vapid header");
    }
    const [, head, claims, signature, key] = match as unknown as string[];
    return {
        signingInput: `${head}.${claims}`,
        header: JSON.parse(Buffer.from(head, "base64url").toString()),
        claims: JSON.parse(Buffer.from(claims, "base64url").toString()),
        signature: Buffer.from(signature, "base64url"),
        key,
    };
}

describe("vapidAuthorization", () => {
    const token = parse(vapidAuthorization(ENDPOINT, KEYS, NOW));

    it("names the push service origin, the subject and a lifetime within 24 hours", () => {
        expect(token.header).toEqual({ typ: "JWT", alg: "ES256" });
        expect(token.claims.aud).toBe("https://fcm.googleapis.com");
        expect(token.claims.sub).toBe("mailto:ops@example.dev");
        const nowSeconds = NOW.getTime() / MS_PER_SECOND;
        expect(token.claims.exp).toBeGreaterThan(nowSeconds);
        expect(token.claims.exp).toBeLessThanOrEqual(
            nowSeconds + SECONDS_PER_DAY
        );
    });

    it("signs with the key whose public half goes in k=", () => {
        expect(token.key).toBe(KEYS.publicKey);
        expect(token.signature).toHaveLength(SIGNATURE_BYTES);
        const publicKey = createPublicKey({
            key: {
                kty: "EC",
                crv: "P-256",
                x: Buffer.from(KEYS.publicKey, "base64url")
                    .subarray(1, X_END)
                    .toString("base64url"),
                y: Buffer.from(KEYS.publicKey, "base64url")
                    .subarray(X_END)
                    .toString("base64url"),
            },
            format: "jwk",
        });

        expect(
            verify(
                "sha256",
                Buffer.from(token.signingInput),
                { key: publicKey, dsaEncoding: "ieee-p1363" },
                token.signature
            )
        ).toBe(true);
    });
});
