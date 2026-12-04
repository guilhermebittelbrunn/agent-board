import { createECDH } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
    webPushConfigState,
    webPushKeys,
} from "@/(shared)/lib/web-push/web-push-config";

const ecdh = createECDH("prime256v1");
ecdh.generateKeys();
const PRIVATE = ecdh.getPrivateKey().toString("base64url");
const PUBLIC_KEY_PATTERN = /^[A-Za-z0-9_-]{87}$/;
const REPEATED_INVALID_CHARS = 43;
const PUBLIC = ecdh.getPublicKey().toString("base64url");

function emulate(on: boolean): void {
    vi.stubEnv("FIRESTORE_EMULATOR_HOST", on ? "127.0.0.1:8080" : "");
}

afterEach(() => {
    vi.unstubAllEnvs();
});

describe("webPushConfigState", () => {
    it("is off without a key outside the emulator, whether absent or empty", () => {
        emulate(false);

        expect(webPushConfigState({}).status).toBe("absent");
        expect(
            webPushConfigState({ WEB_PUSH_VAPID_PRIVATE_KEY: "" }).status
        ).toBe("absent");
        expect(webPushKeys({})).toBeNull();
    });

    it("derives the public key from a valid private key", () => {
        emulate(false);

        const state = webPushConfigState({
            WEB_PUSH_VAPID_PRIVATE_KEY: PRIVATE,
        });

        expect(state.status).toBe("configured");
        expect(state.keys?.publicKey).toBe(PUBLIC);
    });

    it("reads a key of the wrong size or alphabet as invalid, even in the emulator", () => {
        emulate(true);

        for (const value of [
            "invalida",
            "AAAA",
            `${PRIVATE}=`,
            "!".repeat(REPEATED_INVALID_CHARS),
        ]) {
            expect(
                webPushConfigState({ WEB_PUSH_VAPID_PRIVATE_KEY: value })
            ).toEqual({ status: "invalid", keys: null });
        }
    });

    it("uses the development key in the emulator when none is set", () => {
        emulate(true);

        const state = webPushConfigState({});

        expect(state.status).toBe("emulator");
        expect(state.keys?.publicKey).toMatch(PUBLIC_KEY_PATTERN);
    });

    it("takes the subject from WEB_PUSH_SUBJECT, then the app URL, then a reserved address", () => {
        emulate(false);
        const base = { WEB_PUSH_VAPID_PRIVATE_KEY: PRIVATE };

        expect(
            webPushKeys({
                ...base,
                WEB_PUSH_SUBJECT: "mailto:a@b.dev",
                NEXT_PUBLIC_APP_URL: "https://app.dev",
            })?.subject
        ).toBe("mailto:a@b.dev");
        expect(
            webPushKeys({ ...base, NEXT_PUBLIC_APP_URL: "https://app.dev" })
                ?.subject
        ).toBe("https://app.dev");
        expect(webPushKeys(base)?.subject).toBe(
            "mailto:push@agent-board.invalid"
        );
    });
});
