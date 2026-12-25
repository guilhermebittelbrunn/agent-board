import type { ChatWebhookEvent } from "../notification/chatWebhook";

export const CHAT_WEBHOOK_FAILURE_REASONS = [
    "http",
    "timeout",
    "network",
    "secret_unreadable",
] as const;
export type ChatWebhookFailureReason =
    (typeof CHAT_WEBHOOK_FAILURE_REASONS)[number];

/** `status` is the HTTP status, present only when `reason` is `http`. */
export type ChatWebhookErrorDTO = {
    at: string;
    reason: ChatWebhookFailureReason;
    status: number | null;
};

/** Never carries the URL. `encryptionEnabled` is false when the API has no key to seal it. */
export type BoardChatWebhookDTO = {
    encryptionEnabled: boolean;
    configured: boolean;
    events: ChatWebhookEvent[];
    lastError: ChatWebhookErrorDTO | null;
};

/** Without `url`, the saved one stays. */
export type SaveBoardChatWebhookRequest = {
    url?: string;
    events: ChatWebhookEvent[];
};

export type ChatWebhookTestDTO = {
    accepted: boolean;
    lastError: ChatWebhookErrorDTO | null;
};
