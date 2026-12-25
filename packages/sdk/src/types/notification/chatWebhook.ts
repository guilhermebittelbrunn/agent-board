import type { NotificationType } from "./notification";

/** What a board may send to its chat channel. */
export const CHAT_WEBHOOK_EVENTS = [
    "waiting_input",
    "stage_failed",
    "pr_conflict",
    "pr_reviewed",
    "pr_opened",
    "pr_merged",
    "stage_finished",
    "card_moved",
    "retry_scheduled",
    "base_checks_failed",
    "discovery_finished",
    "cycle_finished",
    "cycle_schedule_failed",
    "card_released",
] as const satisfies readonly NotificationType[];

export type ChatWebhookEvent = (typeof CHAT_WEBHOOK_EVENTS)[number];

export const DEFAULT_CHAT_WEBHOOK_EVENTS: readonly ChatWebhookEvent[] = [
    "waiting_input",
    "stage_failed",
    "pr_conflict",
    "pr_opened",
    "pr_merged",
];
