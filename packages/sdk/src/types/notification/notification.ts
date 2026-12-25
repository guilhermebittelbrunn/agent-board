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
    "pr_reviewed",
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
    pr_reviewed: CardParams & {
        prNumber: number;
        reviewerLogin: string;
        reviewState: "approved" | "changes_requested";
    };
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

type NotificationSwitches = Record<NotificationType, boolean>;

/** `HH:mm` on the person's clock; an end before the start means the next morning. */
export type NotificationQuietHours = {
    enabled: boolean;
    start: string;
    end: string;
    /** IANA name. `null` until the person saves one. */
    timeZone: string | null;
};

/** One switch per type for the bell, the same again for push, and `browser` for the native notification. */
export type NotificationPreferences = NotificationSwitches & {
    browser: boolean;
    push: NotificationSwitches;
    quietHours: NotificationQuietHours;
};

/** What is stored and what an update may carry: any subset, down to a single push switch. */
export type NotificationPreferencesPatch = Partial<
    NotificationSwitches & { browser: boolean }
> & {
    push?: Partial<NotificationSwitches>;
    quietHours?: NotificationQuietHours & { timeZone: string };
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
    pr_reviewed: true,
    pr_merged: false,
    base_checks_failed: true,
    discovery_finished: true,
    cycle_finished: true,
    cycle_schedule_failed: true,
    card_released: true,
    browser: false,
    push: {
        stage_failed: true,
        runner_offline: false,
        stage_finished: false,
        waiting_input: true,
        card_moved: false,
        retry_scheduled: false,
        pr_opened: false,
        pr_conflict: true,
        pr_reviewed: false,
        pr_merged: false,
        base_checks_failed: false,
        discovery_finished: false,
        cycle_finished: true,
        cycle_schedule_failed: false,
        card_released: false,
    },
    quietHours: {
        enabled: false,
        start: "22:00",
        end: "07:00",
        timeZone: null,
    },
};

const recordOf = (raw: unknown): Record<string, unknown> =>
    raw !== null && typeof raw === "object" && !Array.isArray(raw)
        ? (raw as Record<string, unknown>)
        : {};

function resolveSwitches<Switches extends Record<string, boolean>>(
    defaults: Switches,
    stored: Record<string, unknown>
): Switches {
    return Object.fromEntries(
        Object.entries(defaults).map(([key, fallback]) => [
            key,
            typeof stored[key] === "boolean" ? stored[key] : fallback,
        ])
    ) as Switches;
}

function resolveQuietHours(
    raw: unknown,
    fallback: NotificationQuietHours
): NotificationQuietHours {
    const { enabled, start, end, timeZone } = recordOf(raw);
    return typeof enabled === "boolean" &&
        typeof start === "string" &&
        typeof end === "string" &&
        typeof timeZone === "string"
        ? { enabled, start, end, timeZone }
        : { ...fallback };
}

/** A switch never saved, or saved with something other than a boolean, reads as its default. */
export function resolveNotificationPreferences(
    raw: unknown
): NotificationPreferences {
    const stored = recordOf(raw);
    const { push, quietHours, ...switches } = DEFAULT_NOTIFICATION_PREFERENCES;
    return {
        ...resolveSwitches(switches, stored),
        push: resolveSwitches(push, recordOf(stored.push)),
        quietHours: resolveQuietHours(stored.quietHours, quietHours),
    };
}
