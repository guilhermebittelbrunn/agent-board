import type { IGetDictionaryResponse } from "@repo/internationalization/utils";
import type { NotificationDTO, NotificationType } from "@repo/sdk/src/types";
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
    card_released: "info",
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
    pr_merged: "task",
    base_checks_failed: "task",
    discovery_finished: "discovery",
    cycle_finished: "cycle",
    cycle_schedule_failed: "cycle",
    card_released: "task",
};

export function notificationOrigin(type: string): NotificationOrigin {
    return isKnownType(type) ? ORIGINS[type] : "other";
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
    const boardId = textParam(params, "boardId");
    if (boardId === null) {
        return null;
    }
    const discoveryId = textParam(params, "discoveryId");
    if (type === "discovery_finished") {
        return discoveryId
            ? { boardId, target: { kind: "discovery", discoveryId } }
            : null;
    }
    const cycleId = textParam(params, "cycleId");
    if (type === "cycle_finished") {
        return cycleId ? { boardId, target: { kind: "cycle", cycleId } } : null;
    }
    if (type === "cycle_schedule_failed" || type === "runner_offline") {
        return null;
    }
    const slug = textParam(params, "cardSlug");
    return slug ? { boardId, target: { kind: "card", slug } } : null;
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

const outcomeBody = (
    outcomes: Record<string, string> | undefined,
    params: NotificationParams
): string | undefined => {
    const outcome = textParam(params, "outcome");
    const marked =
        outcome === "approval" && textParam(params, "ownerLogin") !== null;
    const key = marked ? "approvalMarked" : outcome;
    return key && outcomes && Object.hasOwn(outcomes, key)
        ? outcomes[key]
        : undefined;
};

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
        outcomes?: Record<string, string>;
    } = copy.types[notification.type];
    const params = displayParams(copy, notification);
    const body =
        (params.failed === true && typeCopy.failedBody) ||
        (params.reason === "owner_lost" && typeCopy.ownerLostBody) ||
        outcomeBody(typeCopy.outcomes, params) ||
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
