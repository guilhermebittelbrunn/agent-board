import type { CardLane } from "@repo/kanban-contract";

export const NOTIFICATION_TYPES = [
    "stage_failed",
    "runner_offline",
    "stage_finished",
    "waiting_input",
    "card_moved",
    "retry_scheduled",
    "pr_opened",
    "pr_conflict",
    "pr_merged",
    "base_checks_failed",
    "discovery_finished",
    "cycle_finished",
    "cycle_schedule_failed",
    "card_released",
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export type NotificationParamValue = string | number | boolean | null;

type BoardParams = { boardId: string; boardName: string };

type CardParams = BoardParams & {
    cardSlug: string;
    cardTitle: string;
    stageKey: string | null;
    stageTitle: string | null;
};

/**
 * The values each type's copy interpolates. A notification carries a type and these
 * values, never ready-made text nor a URL: the reader's dictionary turns them into words
 * and the app builds the link from the ids.
 */
export type NotificationParamsByType = {
    stage_failed: CardParams;
    /** `runnerName`: the triggerer's most recently seen runner; `null` when that person has none. */
    runner_offline: CardParams & { runnerName: string | null };
    stage_finished: CardParams;
    waiting_input: CardParams;
    card_moved: CardParams & {
        toStageTitle: string | null;
        toLane: CardLane;
    };
    retry_scheduled: CardParams & { attempt: number; maxAttempts: number };
    pr_opened: CardParams & { prNumber: number };
    pr_conflict: CardParams & { prNumber: number };
    pr_merged: CardParams & { prNumber: number };
    base_checks_failed: CardParams & { prNumber: number; checkName: string };
    discovery_finished: BoardParams & {
        discoveryId: string;
        proposals: number;
        failed: boolean;
    };
    cycle_finished: BoardParams & {
        cycleId: string;
        done: number;
        total: number;
        failed: boolean;
    };
    cycle_schedule_failed: BoardParams & {
        reason: "refused" | "owner_lost";
        /** The API error code that kept the cycle from starting, on `refused`. */
        code: string | null;
        ownerLogin: string;
    };
    card_released: CardParams & {
        outcome:
            | "ready"
            | "approval"
            | "started"
            | "role_lost"
            | "no_executor"
            | "refused";
        /** Who asked the card to start on release; `null` when nobody did. */
        ownerLogin: string | null;
    };
};

/** The API counts unread notifications up to this number; the badge reads `99+` from here on. */
export const NOTIFICATION_UNREAD_COUNT_CAP = 100;

export type NotificationDTO = {
    id: string;
    userId: string;
    /** A type this build does not know still reads, so the client can fall back to generic copy. */
    type: string;
    params: Record<string, NotificationParamValue>;
    readAt: string | null;
    expiresAt: string | null;
    createdAt: string;
    updatedAt: string;
    deletedAt: string | null;
};

export type NotificationUnreadCountDTO = { count: number };

export type MarkNotificationReadResponse = { id: string; readAt: string };

export type MarkAllNotificationsReadResponse = { updated: number };

/** One switch per type, plus `browser` for the native notification of the browser. */
export type NotificationPreferences = Record<NotificationType, boolean> & {
    browser: boolean;
};

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
    stage_failed: true,
    runner_offline: true,
    stage_finished: false,
    waiting_input: true,
    card_moved: false,
    retry_scheduled: false,
    pr_opened: true,
    pr_conflict: true,
    pr_merged: false,
    base_checks_failed: true,
    discovery_finished: true,
    cycle_finished: true,
    cycle_schedule_failed: true,
    card_released: true,
    browser: false,
};

const NOTIFICATION_PREFERENCE_KEYS = [
    ...NOTIFICATION_TYPES,
    "browser",
] as const satisfies readonly (keyof NotificationPreferences)[];

/** A switch never saved, or saved with something other than a boolean, reads as its default. */
export function resolveNotificationPreferences(
    raw: unknown
): NotificationPreferences {
    const stored =
        raw !== null && typeof raw === "object" && !Array.isArray(raw)
            ? (raw as Record<string, unknown>)
            : {};
    const resolved = { ...DEFAULT_NOTIFICATION_PREFERENCES };
    for (const key of NOTIFICATION_PREFERENCE_KEYS) {
        const value = stored[key];
        if (typeof value === "boolean") {
            resolved[key] = value;
        }
    }
    return resolved;
}
