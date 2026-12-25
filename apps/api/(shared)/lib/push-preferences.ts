import type {
    NotificationPreferences,
    NotificationQuietHours,
    NotificationType,
} from "@repo/sdk/src/types";
import { logEvent } from "@repo/shared/utils/helpers/log";

const clockTimeIn = (instant: Date, timeZone: string): string =>
    new Intl.DateTimeFormat("en-GB", {
        timeZone,
        hourCycle: "h23",
        hour: "2-digit",
        minute: "2-digit",
    }).format(instant);

/** Throws when the runtime does not know the zone. */
export function isQuietAt(
    { enabled, start, end, timeZone }: NotificationQuietHours,
    instant: Date
): boolean {
    if (!enabled || timeZone === null) {
        return false;
    }
    const clock = clockTimeIn(instant, timeZone);
    return start < end
        ? clock >= start && clock < end
        : clock >= start || clock < end;
}

export function acceptsPush(
    preferences: NotificationPreferences,
    type: NotificationType,
    now: Date
): boolean {
    if (!(preferences[type] && preferences.push[type])) {
        return false;
    }
    try {
        return !isQuietAt(preferences.quietHours, now);
    } catch (error) {
        // Silencing on a zone nobody can read would mute the phone for good without a trace.
        logEvent("push", "quiet-hours-invalid", {
            reason: error instanceof Error ? error.name : "unknown",
        });
        return true;
    }
}
