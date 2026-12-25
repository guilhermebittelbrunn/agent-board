"use client";

import { getDictionary } from "@repo/internationalization/client";
import { describeNotification } from "@repo/sdk/src/types";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { fetchNotificationsList } from "@/shared/hooks/useListNotifications";
import {
    newUnreadSince,
    showBrowserNotification,
} from "@/shared/lib/browserNotifications";
import {
    BROWSER_NOTIFICATIONS_MAX,
    notificationHref,
} from "@/shared/lib/notifications";

/**
 * Shows the browser's own notification for what arrived since the last reading of the
 * unread count. It reads only when the count went up, and only as many as arrived.
 */
export function useBrowserNotifications({
    latestCount,
    enabled,
}: {
    latestCount: number | null;
    enabled: boolean;
}) {
    const { dictionary, locale } = getDictionary();
    const notificationsCopy = dictionary.apps.app.shared.notifications;
    const router = useRouter();
    const previousCount = useRef<number | null>(null);

    useEffect(() => {
        if (latestCount === null) {
            return;
        }
        const arrived = newUnreadSince(previousCount.current, latestCount);
        previousCount.current = latestCount;
        if (!enabled || arrived === 0) {
            return;
        }
        fetchNotificationsList({
            limit: Math.min(arrived, BROWSER_NOTIFICATIONS_MAX),
        })
            .then((page) => {
                for (const notification of page.items) {
                    if (notification.readAt !== null) {
                        continue;
                    }
                    const { title, body } = describeNotification(
                        notificationsCopy,
                        notification
                    );
                    const href = notificationHref(locale, notification);
                    showBrowserNotification({
                        tag: notification.id,
                        title,
                        body,
                        onClick: () => {
                            if (href) {
                                router.push(href);
                            }
                        },
                    });
                }
            })
            .catch(() => {
                // The bell already shows the new count; a failed read only costs the pop-up.
            });
    }, [latestCount, enabled, locale, notificationsCopy, router]);
}
