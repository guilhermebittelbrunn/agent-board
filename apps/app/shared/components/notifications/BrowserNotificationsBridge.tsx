"use client";

import { useBrowserNotifications } from "@/shared/hooks/useBrowserNotifications";
import { useMyAccount } from "@/shared/hooks/useMyAccount";
import { useUnreadNotificationsCount } from "@/shared/hooks/useUnreadNotificationsCount";

export function BrowserNotificationsBridge() {
    const { latestCount } = useUnreadNotificationsCount();
    const { data: account } = useMyAccount();
    useBrowserNotifications({
        latestCount,
        enabled: account?.preferences.notifications.browser ?? false,
    });
    return null;
}
