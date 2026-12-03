import type { CreatePushSubscriptionRequest } from "@repo/sdk/src/types";

export type WebPushSupport =
    | "supported"
    | "unsupported"
    | "needs-home-screen"
    | "denied";

const SERVICE_WORKER_URL = "/sw.js";
const BASE64_BLOCK = 4;

const hasPushApis = (): boolean =>
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window;

/** Safari on iOS only lets a page subscribe after it was added to the Home Screen. */
const isIosOutsideHomeScreen = (): boolean =>
    (navigator as Navigator & { standalone?: boolean }).standalone === false;

export function webPushSupport(): WebPushSupport {
    if (isIosOutsideHomeScreen()) {
        return "needs-home-screen";
    }
    if (!hasPushApis()) {
        return "unsupported";
    }
    return window.Notification.permission === "denied" ? "denied" : "supported";
}

export async function currentPushSubscription(): Promise<PushSubscription | null> {
    if (!hasPushApis()) {
        return null;
    }
    const registration =
        await navigator.serviceWorker.getRegistration(SERVICE_WORKER_URL);
    return (await registration?.pushManager.getSubscription()) ?? null;
}

/** The id the API gives the same endpoint: SHA-256 of it, in base64url. */
export async function pushDeviceIdOf(endpoint: string): Promise<string> {
    const digest = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(endpoint)
    );
    return btoa(String.fromCharCode(...new Uint8Array(digest)))
        .replaceAll("+", "-")
        .replaceAll("/", "_")
        .replaceAll("=", "");
}

function applicationServerKeyOf(publicKey: string): Uint8Array<ArrayBuffer> {
    const padded = publicKey
        .replaceAll("-", "+")
        .replaceAll("_", "/")
        .padEnd(Math.ceil(publicKey.length / BASE64_BLOCK) * BASE64_BLOCK, "=");
    return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
}

const sameKey = (
    left: ArrayBuffer | null,
    right: Uint8Array<ArrayBuffer>
): boolean =>
    left !== null &&
    left.byteLength === right.byteLength &&
    new Uint8Array(left).every((byte, index) => byte === right[index]);

/** The browser refused or could not subscribe; the API was never reached. */
export class PushSubscribeError extends Error {
    constructor() {
        super("push-subscribe-failed");
        this.name = "PushSubscribeError";
    }
}

/** The permission is asked first: iOS only accepts the request coming from a tap. */
export async function subscribeThisDevice(
    publicKey: string
): Promise<CreatePushSubscriptionRequest> {
    try {
        return await subscribeInBrowser(publicKey);
    } catch {
        throw new PushSubscribeError();
    }
}

async function subscribeInBrowser(
    publicKey: string
): Promise<CreatePushSubscriptionRequest> {
    const permission = await window.Notification.requestPermission();
    if (permission !== "granted") {
        throw new Error("push-permission-denied");
    }
    await navigator.serviceWorker.register(SERVICE_WORKER_URL, { scope: "/" });
    const registration = await navigator.serviceWorker.ready;
    const applicationServerKey = applicationServerKeyOf(publicKey);

    const existing = await registration.pushManager.getSubscription();
    if (
        existing &&
        !sameKey(existing.options.applicationServerKey, applicationServerKey)
    ) {
        await existing.unsubscribe();
    }
    const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey,
    });
    const { endpoint, keys } = subscription.toJSON();
    if (!(endpoint && keys?.p256dh && keys.auth)) {
        throw new Error("push-subscription-incomplete");
    }
    return { endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } };
}

/** Best effort: a browser that cannot cancel must not block whoever is leaving the account. */
export async function unsubscribeThisDevice(): Promise<void> {
    try {
        const subscription = await currentPushSubscription();
        await subscription?.unsubscribe();
    } catch {
        return;
    }
}
