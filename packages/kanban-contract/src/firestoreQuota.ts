export const FIRESTORE_QUOTA_EXCEEDED = "FIRESTORE_QUOTA_EXCEEDED";
/** The free Firestore quota resets at midnight in this time zone (08:00 UTC in winter, 07:00 UTC in US summer time). */
export const FIRESTORE_QUOTA_TIME_ZONE = "America/Los_Angeles";

const MS_PER_SECOND = 1000;

const zonedPartsFormatter = new Intl.DateTimeFormat("en-US", {
    timeZone: FIRESTORE_QUOTA_TIME_ZONE,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
});

function zonedWallClockMs(instant: Date): number {
    const parts: Record<string, number> = {};
    for (const part of zonedPartsFormatter.formatToParts(instant)) {
        if (part.type !== "literal") {
            parts[part.type] = Number(part.value);
        }
    }
    return Date.UTC(
        parts.year,
        parts.month - 1,
        parts.day,
        parts.hour,
        parts.minute,
        parts.second
    );
}

const zoneOffsetMs = (instant: Date): number =>
    zonedWallClockMs(instant) -
    Math.floor(instant.getTime() / MS_PER_SECOND) * MS_PER_SECOND;

export function nextFirestoreQuotaReset(now: Date): Date {
    const wallClock = new Date(zonedWallClockMs(now));
    const nextMidnightWallClock = Date.UTC(
        wallClock.getUTCFullYear(),
        wallClock.getUTCMonth(),
        wallClock.getUTCDate() + 1
    );
    // The offset at midnight can differ from the offset now on the day the clocks change, so it is
    // read again at the first guess.
    const firstGuess = nextMidnightWallClock - zoneOffsetMs(now);
    return new Date(nextMidnightWallClock - zoneOffsetMs(new Date(firstGuess)));
}
