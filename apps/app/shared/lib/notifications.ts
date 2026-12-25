import type { IGetDictionaryResponse } from "@repo/internationalization/utils";
import {
    isNotificationType,
    type NotificationDTO,
    type NotificationType,
    notificationPath,
    notificationTextParam,
} from "@repo/sdk/src/types";
import type { DetailTarget } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/detailOverlayContext";
import { withLocalePath } from "./localePath";

export const NOTIFICATIONS_PAGE_SIZE = 10;

/**
 * How often the bell asks for the unread count while the tab is visible. Each request
 * costs a few Firestore reads (the guard and one aggregation), so a shorter interval
 * multiplies the free daily quota spent per open tab.
 */
export const NOTIFICATIONS_POLL_INTERVAL_MS = 60_000;

/** The most notices the browser shows at once when several arrive between two polls. */
export const BROWSER_NOTIFICATIONS_MAX = 3;

export type NotificationLevel = "info" | "warning" | "error";

export type NotificationsCopy =
    IGetDictionaryResponse["dictionary"]["apps"]["app"]["shared"]["notifications"];

const LEVELS: Record<NotificationType, NotificationLevel> = {
    stage_failed: "error",
    runner_offline: "warning",
    stage_finished: "info",
    waiting_input: "warning",
    card_moved: "info",
    retry_scheduled: "warning",
    pr_opened: "info",
    pr_conflict: "warning",
    pr_reviewed: "info",
    pr_merged: "info",
    base_checks_failed: "error",
    discovery_finished: "info",
    cycle_finished: "info",
    cycle_schedule_failed: "warning",
    card_released: "info",
};

export type NotificationOrigin =
    | "task"
    | "discovery"
    | "cycle"
    | "runner"
    | "other";

const ORIGINS: Record<NotificationType, NotificationOrigin> = {
    stage_failed: "task",
    runner_offline: "runner",
    stage_finished: "task",
    waiting_input: "task",
    card_moved: "task",
    retry_scheduled: "task",
    pr_opened: "task",
    pr_conflict: "task",
    pr_reviewed: "task",
    pr_merged: "task",
    base_checks_failed: "task",
    discovery_finished: "discovery",
    cycle_finished: "cycle",
    cycle_schedule_failed: "cycle",
    card_released: "task",
};

export function notificationOrigin(type: string): NotificationOrigin {
    return isNotificationType(type) ? ORIGINS[type] : "other";
}

export type NotificationDetailTarget = {
    boardId: string;
    target: DetailTarget;
};

/** The detail a notification opens over the board; `null` when its link is a page only. */
export function notificationDetailTarget(
    notification: Pick<NotificationDTO, "type" | "params">
): NotificationDetailTarget | null {
    const { params, type } = notification;
    const boardId = notificationTextParam(params, "boardId");
    if (boardId === null) {
        return null;
    }
    const discoveryId = notificationTextParam(params, "discoveryId");
    if (type === "discovery_finished") {
        return discoveryId
            ? { boardId, target: { kind: "discovery", discoveryId } }
            : null;
    }
    const cycleId = notificationTextParam(params, "cycleId");
    if (type === "cycle_finished") {
        return cycleId ? { boardId, target: { kind: "cycle", cycleId } } : null;
    }
    if (type === "cycle_schedule_failed" || type === "runner_offline") {
        return null;
    }
    const slug = notificationTextParam(params, "cardSlug");
    return slug ? { boardId, target: { kind: "card", slug } } : null;
}

export function notificationLevel(type: string): NotificationLevel {
    return isNotificationType(type) ? LEVELS[type] : "info";
}

export function notificationHref(
    locale: string,
    notification: Pick<NotificationDTO, "type" | "params">
): string | null {
    const path = notificationPath(notification);
    return path ? withLocalePath(locale, path) : null;
}
