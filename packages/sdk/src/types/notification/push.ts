import type { NotificationType } from "./notification";

/** The notices that also go out as a push to the person's devices. */
export const PUSH_NOTIFICATION_TYPES = [
    "waiting_input",
    "stage_failed",
    "pr_conflict",
] as const satisfies readonly NotificationType[];

export type PushNotificationType = (typeof PUSH_NOTIFICATION_TYPES)[number];

export type PushDeviceType = "desktop" | "mobile" | "tablet";

/** A subscribed device. The endpoint and its keys never leave the API. */
export type PushSubscriptionDTO = {
    id: string;
    browser: string | null;
    os: string | null;
    deviceType: PushDeviceType | null;
    createdAt: string;
};

/** `publicKey` is `null` when the API has no VAPID key: the app hides the feature. */
export type PushSubscriptionsDTO = {
    publicKey: string | null;
    devices: PushSubscriptionDTO[];
};

/** What `PushSubscription.toJSON()` gives in the browser. */
export type CreatePushSubscriptionRequest = {
    endpoint: string;
    keys: { p256dh: string; auth: string };
};
