import {
    NOTIFICATION_TYPES,
    type NotificationDTO,
    type NotificationType,
} from "./notification";

type NotificationParams = NotificationDTO["params"];

type NotificationTypeCopy = {
    title: string;
    body: string;
    failedBody?: string;
    ownerLostBody?: string;
    changesRequestedBody?: string;
    outcomes?: Record<string, string>;
};

/** The words of the reader's dictionary; this package does not depend on it. */
export type NotificationCopy = {
    lanes: Record<string, string>;
    types: Record<NotificationType, NotificationTypeCopy>;
    fallback: { title: string; body: string };
    unknownStage: string;
    unknownRunner: string;
};

export function isNotificationType(type: string): type is NotificationType {
    return (NOTIFICATION_TYPES as readonly string[]).includes(type);
}

export const notificationTextParam = (
    params: NotificationParams,
    key: string
): string | null => {
    const value = params[key];
    return typeof value === "string" && value !== "" ? value : null;
};

const boardPath = (params: NotificationParams): string | null => {
    const boardId = notificationTextParam(params, "boardId");
    return boardId ? `/boards/${encodeURIComponent(boardId)}` : null;
};

/** Path without the locale prefix, built from the ids the notification carries. */
export function notificationPath(
    notification: Pick<NotificationDTO, "type" | "params">
): string | null {
    const { params } = notification;
    const board = boardPath(params);
    if (board === null) {
        return null;
    }
    const discoveryId = notificationTextParam(params, "discoveryId");
    if (notification.type === "discovery_finished" && discoveryId) {
        return `${board}/discoveries/${encodeURIComponent(discoveryId)}`;
    }
    const cycleId = notificationTextParam(params, "cycleId");
    if (notification.type === "cycle_finished" && cycleId) {
        return `${board}/cycles/${encodeURIComponent(cycleId)}`;
    }
    if (notification.type === "cycle_schedule_failed") {
        return `${board}/settings`;
    }
    const cardSlug = notificationTextParam(params, "cardSlug");
    return cardSlug ? `${board}/cards/${encodeURIComponent(cardSlug)}` : board;
}

/** Fills the values the copy needs that the API leaves to the reader's words. */
function displayParams(
    copy: NotificationCopy,
    notification: Pick<NotificationDTO, "type" | "params">
): NotificationParams {
    const { params } = notification;
    const toLane = notificationTextParam(params, "toLane");
    const laneTitle =
        toLane && Object.hasOwn(copy.lanes, toLane) ? copy.lanes[toLane] : null;
    return {
        ...params,
        stageTitle:
            notificationTextParam(params, "stageTitle") ?? copy.unknownStage,
        toStageTitle:
            notificationTextParam(params, "toStageTitle") ?? laneTitle,
        runnerName:
            notificationTextParam(params, "runnerName") ?? copy.unknownRunner,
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
    const outcome = notificationTextParam(params, "outcome");
    const marked =
        outcome === "approval" &&
        notificationTextParam(params, "ownerLogin") !== null;
    const key = marked ? "approvalMarked" : outcome;
    return key && outcomes && Object.hasOwn(outcomes, key)
        ? outcomes[key]
        : undefined;
};

/** A type this build does not know falls back to generic copy instead of breaking the list. */
export function describeNotification(
    copy: NotificationCopy,
    notification: Pick<NotificationDTO, "type" | "params">
): { title: string; body: string } {
    if (!isNotificationType(notification.type)) {
        return copy.fallback;
    }
    const typeCopy = copy.types[notification.type];
    const params = displayParams(copy, notification);
    const body =
        (params.failed === true && typeCopy.failedBody) ||
        (params.reason === "owner_lost" && typeCopy.ownerLostBody) ||
        (params.reviewState === "changes_requested" &&
            typeCopy.changesRequestedBody) ||
        outcomeBody(typeCopy.outcomes, params) ||
        typeCopy.body;
    return {
        title: interpolate(typeCopy.title, params),
        body: interpolate(body, params),
    };
}
