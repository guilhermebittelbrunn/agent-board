import type { IGetDictionaryResponse } from "@repo/internationalization/utils";
import type { NotificationDTO, NotificationType } from "@repo/sdk/src/types";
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

type NotificationParams = NotificationDTO["params"];

const LEVELS: Record<NotificationType, NotificationLevel> = {
    stage_failed: "error",
    runner_offline: "warning",
    stage_finished: "info",
    waiting_input: "warning",
    card_moved: "info",
    retry_scheduled: "warning",
    pr_opened: "info",
    pr_conflict: "warning",
    pr_merged: "info",
    base_checks_failed: "error",
    discovery_finished: "info",
    cycle_finished: "info",
    cycle_schedule_failed: "warning",
};

const textParam = (params: NotificationParams, key: string): string | null => {
    const value = params[key];
    return typeof value === "string" && value !== "" ? value : null;
};

const boardPath = (params: NotificationParams): string | null => {
    const boardId = textParam(params, "boardId");
    return boardId ? `/boards/${encodeURIComponent(boardId)}` : null;
};

/** Path without the locale prefix, built from the ids the notification carries. */
function notificationPath(
    notification: Pick<NotificationDTO, "type" | "params">
): string | null {
    const { params } = notification;
    const board = boardPath(params);
    if (board === null) {
        return null;
    }
    const discoveryId = textParam(params, "discoveryId");
    if (notification.type === "discovery_finished" && discoveryId) {
        return `${board}/discoveries/${encodeURIComponent(discoveryId)}`;
    }
    const cycleId = textParam(params, "cycleId");
    if (notification.type === "cycle_finished" && cycleId) {
        return `${board}/cycles/${encodeURIComponent(cycleId)}`;
    }
    if (notification.type === "cycle_schedule_failed") {
        return `${board}/settings`;
    }
    const cardSlug = textParam(params, "cardSlug");
    return cardSlug ? `${board}/cards/${encodeURIComponent(cardSlug)}` : board;
}

function isKnownType(type: string): type is NotificationType {
    return Object.hasOwn(LEVELS, type);
}

/** Fills the values the copy needs that the API leaves to the reader's words. */
function displayParams(
    copy: NotificationsCopy,
    notification: Pick<NotificationDTO, "type" | "params">
): NotificationParams {
    const { params } = notification;
    const toLane = textParam(params, "toLane");
    const laneTitle =
        toLane && Object.hasOwn(copy.lanes, toLane)
            ? copy.lanes[toLane as keyof NotificationsCopy["lanes"]]
            : null;
    return {
        ...params,
        stageTitle: textParam(params, "stageTitle") ?? copy.unknownStage,
        toStageTitle: textParam(params, "toStageTitle") ?? laneTitle,
        runnerName: textParam(params, "runnerName") ?? copy.unknownRunner,
    };
}

function interpolate(template: string, params: NotificationParams): string {
    return template.replace(/\{(\w+)\}/g, (placeholder, key: string) =>
        Object.hasOwn(params, key) && params[key] !== null
            ? String(params[key])
            : placeholder
    );
}

/** A type this build does not know falls back to generic copy instead of breaking the list. */
export function describeNotification(
    copy: NotificationsCopy,
    notification: Pick<NotificationDTO, "type" | "params">
): { title: string; body: string } {
    if (!isKnownType(notification.type)) {
        return copy.fallback;
    }
    const typeCopy: {
        title: string;
        body: string;
        failedBody?: string;
        ownerLostBody?: string;
    } = copy.types[notification.type];
    const params = displayParams(copy, notification);
    const body =
        (params.failed === true && typeCopy.failedBody) ||
        (params.reason === "owner_lost" && typeCopy.ownerLostBody) ||
        typeCopy.body;
    return {
        title: interpolate(typeCopy.title, params),
        body: interpolate(body, params),
    };
}

export function notificationLevel(type: string): NotificationLevel {
    return isKnownType(type) ? LEVELS[type] : "info";
}

export function notificationHref(
    locale: string,
    notification: Pick<NotificationDTO, "type" | "params">
): string | null {
    const path = notificationPath(notification);
    return path ? withLocalePath(locale, path) : null;
}
