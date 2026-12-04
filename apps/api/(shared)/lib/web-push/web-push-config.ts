import { createECDH } from "node:crypto";
import { firestoreEmulatorHost } from "@repo/auth/emulator";

const PRIVATE_KEY_BYTES = 32;
const BASE64URL = /^[A-Za-z0-9_-]+$/;
const FALLBACK_SUBJECT = "mailto:push@agent-board.invalid";

/**
 * Only ever used while the Firestore emulator holds the data, so no real device is ever
 * subscribed to it. It is public on purpose: a push signed with it proves nothing.
 */
const EMULATOR_PRIVATE_KEY = "QhDGPjk6jtX0FKUg8KdGG_I9agSldQFdKcLNRUVm_sU";

/**
 * Takes the variables instead of importing `@/env` so the boot notice in
 * `instrumentation.ts` can read `process.env` without validating every other variable.
 */
export type WebPushVariables = {
    WEB_PUSH_VAPID_PRIVATE_KEY?: string;
    WEB_PUSH_SUBJECT?: string;
    NEXT_PUBLIC_APP_URL?: string;
};

export type WebPushKeys = {
    privateKey: Buffer;
    publicKey: string;
    subject: string;
};

export type WebPushConfigState =
    | { status: "configured" | "emulator"; keys: WebPushKeys }
    | { status: "absent" | "invalid"; keys: null };

function deriveKeys(
    encoded: string,
    variables: WebPushVariables
): WebPushKeys | null {
    const trimmed = encoded.trim();
    if (!BASE64URL.test(trimmed)) {
        return null;
    }
    const privateKey = Buffer.from(trimmed, "base64url");
    if (privateKey.length !== PRIVATE_KEY_BYTES) {
        return null;
    }
    try {
        const ecdh = createECDH("prime256v1");
        ecdh.setPrivateKey(privateKey);
        return {
            privateKey,
            publicKey: ecdh.getPublicKey().toString("base64url"),
            subject:
                variables.WEB_PUSH_SUBJECT ||
                variables.NEXT_PUBLIC_APP_URL ||
                FALLBACK_SUBJECT,
        };
    } catch {
        return null;
    }
}

/** An invalid key switches the feature off even in the emulator, so the degraded mode can be tried. */
export function webPushConfigState(
    variables: WebPushVariables
): WebPushConfigState {
    const value = variables.WEB_PUSH_VAPID_PRIVATE_KEY || "";
    if (value) {
        const keys = deriveKeys(value, variables);
        return keys
            ? { status: "configured", keys }
            : { status: "invalid", keys: null };
    }
    if (firestoreEmulatorHost()) {
        const keys = deriveKeys(EMULATOR_PRIVATE_KEY, variables);
        return keys
            ? { status: "emulator", keys }
            : { status: "invalid", keys: null };
    }
    return { status: "absent", keys: null };
}

export const webPushKeys = (variables: WebPushVariables): WebPushKeys | null =>
    webPushConfigState(variables).keys;
