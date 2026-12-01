export type BrowserNotificationPermission =
    | NotificationPermission
    | "unsupported";

export function browserNotificationPermission(): BrowserNotificationPermission {
    if (typeof window === "undefined" || !("Notification" in window)) {
        return "unsupported";
    }
    return window.Notification.permission;
}

export async function requestBrowserNotificationPermission(): Promise<BrowserNotificationPermission> {
    if (browserNotificationPermission() === "unsupported") {
        return "unsupported";
    }
    return await window.Notification.requestPermission();
}

/**
 * How many new notifications arrived between two readings of the unread count. The first
 * reading only sets the baseline: what was already unread when the tab opened is not news.
 */
export function newUnreadSince(
    previous: number | null,
    current: number
): number {
    return previous === null ? 0 : Math.max(0, current - previous);
}

export function showBrowserNotification(input: {
    tag: string;
    title: string;
    body: string;
    onClick: () => void;
}): void {
    if (browserNotificationPermission() !== "granted") {
        return;
    }
    const notice = new window.Notification(input.title, {
        body: input.body,
        tag: input.tag,
    });
    notice.onclick = () => {
        window.focus();
        input.onClick();
        notice.close();
    };
}
