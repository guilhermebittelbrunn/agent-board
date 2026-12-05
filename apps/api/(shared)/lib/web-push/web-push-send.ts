import type { WebPushKeys } from "./web-push-config";
import { encryptPushPayload, vapidAuthorization } from "./web-push-crypto";

const PUSH_TIMEOUT_MS = 5000;
const PUSH_TTL_SECONDS = 86_400;
const HTTP_NOT_FOUND = 404;
const HTTP_GONE = 410;

export type PushTarget = { endpoint: string; p256dh: string; auth: string };

/** `gone`: the push service says the subscription no longer exists. */
export type PushDelivery = "delivered" | "gone" | "failed";

export async function sendWebPush(
    target: PushTarget,
    payload: string,
    keys: WebPushKeys,
    now: Date
): Promise<PushDelivery> {
    try {
        const response = await fetch(target.endpoint, {
            method: "POST",
            headers: {
                "Content-Encoding": "aes128gcm",
                "Content-Type": "application/octet-stream",
                TTL: String(PUSH_TTL_SECONDS),
                Urgency: "high",
                Authorization: vapidAuthorization(target.endpoint, keys, now),
            },
            body: new Uint8Array(
                encryptPushPayload(Buffer.from(payload), target)
            ),
            redirect: "error",
            signal: AbortSignal.timeout(PUSH_TIMEOUT_MS),
        });
        if (response.ok) {
            return "delivered";
        }
        return response.status === HTTP_NOT_FOUND ||
            response.status === HTTP_GONE
            ? "gone"
            : "failed";
    } catch {
        return "failed";
    }
}
