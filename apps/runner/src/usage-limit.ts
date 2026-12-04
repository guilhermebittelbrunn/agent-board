export type UsageLimit = { resetAt: string | null };

const LIMIT_TEXT = [
    /usage limit reached/i,
    /hit your (?:session |weekly |opus |sonnet )?limit/i,
    /\blimit reached\s*[∙·]\s*resets/i,
    /out of extra usage/i,
];
const EPOCH_RESET = /usage limit reached\|(\d{10,13})/i;
const CLOCK_RESET =
    /\bresets?\s+(?:at\s+)?(?:(mon|tue|wed|thu|fri|sat|sun)\w*\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?(?:\s*\(([^)]+)\))?/i;

/** Copy of `USAGE_LIMIT_MAX_WAIT_MS` from `@repo/kanban-contract` (see `config.ts`). */
const MAX_WAIT_DAYS = 8;
const MS_PER_DAY = 86_400_000;
export const USAGE_LIMIT_MAX_WAIT_MS = MAX_WAIT_DAYS * MS_PER_DAY;

const WEEKDAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
const EPOCH_SECONDS_DIGITS = 10;
const MS_PER_SECOND = 1000;
const HOURS_PER_HALF_DAY = 12;
const LAST_HOUR = 23;
const LAST_MINUTE = 59;
const WEEKDAY_LENGTH = 3;
const DAYS_PER_WEEK = 7;

type WallClock = {
    year: number;
    month: number;
    day: number;
    hour: number;
    minute: number;
};

function isTimeZone(name: string): boolean {
    try {
        new Intl.DateTimeFormat("en-US", { timeZone: name });
        return true;
    } catch {
        return false;
    }
}

function wallClockIn(
    instant: Date,
    timeZone: string
): WallClock & { second: number; weekday: number } {
    const parts = new Intl.DateTimeFormat("en-US", {
        timeZone,
        hourCycle: "h23",
        year: "numeric",
        month: "numeric",
        day: "numeric",
        hour: "numeric",
        minute: "numeric",
        second: "numeric",
        weekday: "short",
    }).formatToParts(instant);
    const read = (type: string): string =>
        parts.find((part) => part.type === type)?.value ?? "0";
    return {
        year: Number(read("year")),
        month: Number(read("month")),
        day: Number(read("day")),
        hour: Number(read("hour")),
        minute: Number(read("minute")),
        second: Number(read("second")),
        weekday: WEEKDAYS.indexOf(
            read("weekday").slice(0, WEEKDAY_LENGTH).toLowerCase()
        ),
    };
}

function offsetMs(instantMs: number, timeZone: string): number {
    const wall = wallClockIn(new Date(instantMs), timeZone);
    const asUtc = Date.UTC(
        wall.year,
        wall.month - 1,
        wall.day,
        wall.hour,
        wall.minute,
        wall.second
    );
    const wholeSeconds = Math.floor(instantMs / MS_PER_SECOND) * MS_PER_SECOND;
    return asUtc - wholeSeconds;
}

/** The instant of a wall-clock time in an IANA zone, through `Intl` (no date library in the runner). */
function zonedInstant(wall: WallClock, timeZone: string): Date {
    const naive = Date.UTC(
        wall.year,
        wall.month - 1,
        wall.day,
        wall.hour,
        wall.minute
    );
    const first = naive - offsetMs(naive, timeZone);
    return new Date(naive - offsetMs(first, timeZone));
}

function hourOf(hour: number, meridiem: string | undefined): number | null {
    if (meridiem === undefined) {
        return hour <= LAST_HOUR ? hour : null;
    }
    if (hour < 1 || hour > HOURS_PER_HALF_DAY) {
        return null;
    }
    const morning = meridiem.toLowerCase() === "am";
    return (hour % HOURS_PER_HALF_DAY) + (morning ? 0 : HOURS_PER_HALF_DAY);
}

function clockReset(
    match: RegExpMatchArray,
    now: Date,
    localTimeZone: string
): Date | null {
    const [, weekdayText, hourText, minuteText, meridiem, zoneText] = match;
    if (meridiem === undefined && minuteText === undefined) {
        return null;
    }
    const hour = hourOf(Number(hourText), meridiem);
    const minute = Number(minuteText ?? "0");
    const zone = zoneText?.trim();
    const timeZone =
        zone !== undefined && isTimeZone(zone) ? zone : localTimeZone;
    if (hour === null || minute > LAST_MINUTE) {
        return null;
    }
    const today = wallClockIn(now, timeZone);
    const weekday =
        weekdayText === undefined
            ? null
            : WEEKDAYS.indexOf(
                  weekdayText.slice(0, WEEKDAY_LENGTH).toLowerCase()
              );
    const lastOffset = weekday === null ? 1 : DAYS_PER_WEEK;
    for (let offset = 0; offset <= lastOffset; offset++) {
        const day = new Date(
            Date.UTC(today.year, today.month - 1, today.day + offset)
        );
        const candidate = zonedInstant(
            {
                year: day.getUTCFullYear(),
                month: day.getUTCMonth() + 1,
                day: day.getUTCDate(),
                hour,
                minute,
            },
            timeZone
        );
        const weekdayMatches = weekday === null || day.getUTCDay() === weekday;
        if (weekdayMatches && candidate.getTime() > now.getTime()) {
            return candidate;
        }
    }
    return null;
}

function epochReset(digits: string): Date {
    const value = Number(digits);
    return new Date(
        digits.length <= EPOCH_SECONDS_DIGITS ? value * MS_PER_SECOND : value
    );
}

/**
 * The usage limit the text reports, with its reset time when the text says it; `null` when the
 * text is not a subscription limit. A time outside the next eight days is not trusted.
 */
export function readUsageLimit(
    text: string,
    now: Date,
    localTimeZone: string = Intl.DateTimeFormat().resolvedOptions().timeZone
): UsageLimit | null {
    if (!LIMIT_TEXT.some((pattern) => pattern.test(text))) {
        return null;
    }
    const epoch = EPOCH_RESET.exec(text);
    const clock = CLOCK_RESET.exec(text);
    let reset: Date | null = null;
    if (epoch?.[1] !== undefined) {
        reset = epochReset(epoch[1]);
    } else if (clock !== null) {
        reset = clockReset(clock, now, localTimeZone);
    }
    const ahead = reset === null ? Number.NaN : reset.getTime() - now.getTime();
    const trusted = ahead > 0 && ahead <= USAGE_LIMIT_MAX_WAIT_MS;
    return { resetAt: trusted && reset !== null ? reset.toISOString() : null };
}
