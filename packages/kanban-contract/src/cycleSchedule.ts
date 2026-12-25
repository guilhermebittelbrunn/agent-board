/** biome-ignore-all lint/style/noMagicNumbers: weekdays, clock fields and minute arithmetic of the calendar; naming each would hide what the code says. */
import { z } from "zod";
import { cycleOptionsSchema, MAX_CYCLE_SPECS } from "./cycle";
import { zonedDateKey } from "./flowMetrics";

export const CYCLE_SCHEDULE_DAYS = [1, 2, 3, 4, 5, 6, 7] as const;
export const CYCLE_SCHEDULE_CATCH_UP_MS = 3 * 60 * 60 * 1000;

const DAY_MS = 86_400_000;
const LOOKBACK_DAYS = 7;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export const CYCLE_SCHEDULE_OUTCOMES = [
    "pending",
    "started",
    "queued",
    "no_specs",
    "previous_active",
    "refused",
    "owner_lost",
    "missed",
] as const;
export type CycleScheduleOutcome = (typeof CYCLE_SCHEDULE_OUTCOMES)[number];

export const cycleScheduleOptionsSchema = cycleOptionsSchema.omit({
    requestedExecutor: true,
});
export type CycleScheduleOptions = z.infer<typeof cycleScheduleOptionsSchema>;

export const DEFAULT_CYCLE_SCHEDULE_OPTIONS: CycleScheduleOptions = {
    until: "pull_request",
    concurrency: 1,
    onFailure: "skip",
};

export const DEFAULT_CYCLE_SCHEDULE_TIME = "22:00";
export const DEFAULT_CYCLE_SCHEDULE_DAYS = [1, 2, 3, 4, 5];
export const DEFAULT_CYCLE_SCHEDULE_SPEC_COUNT = 3;

function isIanaTimeZone(value: string): boolean {
    try {
        new Intl.DateTimeFormat("en-US", { timeZone: value });
        return true;
    } catch {
        return false;
    }
}

export const clockTimeSchema = z.string().regex(TIME);
export const timeZoneSchema = z.string().min(1).max(64).refine(isIanaTimeZone);

export const cycleScheduleInputSchema = z
    .object({
        enabled: z.boolean(),
        time: clockTimeSchema,
        days: z
            .array(z.number().int().min(1).max(7))
            .min(1)
            .max(7)
            .refine((days) => new Set(days).size === days.length),
        specCount: z.number().int().min(1).max(MAX_CYCLE_SPECS),
        timeZone: timeZoneSchema,
        options: cycleScheduleOptionsSchema,
    })
    .strict();
export type CycleScheduleInput = z.infer<typeof cycleScheduleInputSchema>;

export type CycleScheduleClock = Pick<
    CycleScheduleInput,
    "time" | "days" | "timeZone"
>;

function offsetMs(instantMs: number, timeZone: string): number {
    const parts = new Intl.DateTimeFormat("en-US", {
        timeZone,
        hourCycle: "h23",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
    }).formatToParts(new Date(instantMs));
    const value = (type: string) =>
        Number(parts.find((part) => part.type === type)?.value);
    const local = Date.UTC(
        value("year"),
        value("month") - 1,
        value("day"),
        value("hour"),
        value("minute"),
        value("second")
    );
    return local - Math.floor(instantMs / 1000) * 1000;
}

/** The instant of `HH:mm` on `dateKey` (YYYY-MM-DD) in `timeZone`. */
export function zonedInstant(
    dateKey: string,
    time: string,
    timeZone: string
): Date {
    const naive = Date.parse(`${dateKey}T${time}:00Z`);
    const first = naive - offsetMs(naive, timeZone);
    return new Date(naive - offsetMs(first, timeZone));
}

const addDays = (dateKey: string, days: number): string =>
    new Date(Date.parse(`${dateKey}T00:00:00Z`) + days * DAY_MS)
        .toISOString()
        .slice(0, 10);

/** ISO weekday of a calendar date: 1 = Monday … 7 = Sunday. */
const isoWeekday = (dateKey: string): number =>
    new Date(`${dateKey}T00:00:00Z`).getUTCDay() || 7;

/** The latest scheduled instant at or before `now`, looking back a week. */
export function latestScheduleSlot(
    clock: CycleScheduleClock,
    now: Date
): Date | null {
    const today = zonedDateKey(now, clock.timeZone);
    for (let back = 0; back <= LOOKBACK_DAYS; back += 1) {
        const key = addDays(today, -back);
        if (!clock.days.includes(isoWeekday(key))) {
            continue;
        }
        const slot = zonedInstant(key, clock.time, clock.timeZone);
        if (slot.getTime() <= now.getTime()) {
            return slot;
        }
    }
    return null;
}

/** The first scheduled instant after `now`. */
export function nextScheduleSlot(
    clock: CycleScheduleClock,
    now: Date
): Date | null {
    const today = zonedDateKey(now, clock.timeZone);
    for (let ahead = 0; ahead <= LOOKBACK_DAYS + 1; ahead += 1) {
        const key = addDays(today, ahead);
        if (!clock.days.includes(isoWeekday(key))) {
            continue;
        }
        const slot = zonedInstant(key, clock.time, clock.timeZone);
        if (slot.getTime() > now.getTime()) {
            return slot;
        }
    }
    return null;
}

export type CycleScheduleDue = { kind: "fire" | "missed"; slot: Date } | null;

/**
 * Pure. Only the latest slot counts: one at or after `armedAt`, newer than `lastSlot`.
 * Up to `CYCLE_SCHEDULE_CATCH_UP_MS` late it fires; later than that it is recorded as missed.
 */
export function dueScheduleSlot(input: {
    schedule: CycleScheduleClock & { enabled: boolean; armedAt: string };
    lastSlot: string | null;
    now: Date;
}): CycleScheduleDue {
    const { schedule, lastSlot, now } = input;
    if (!schedule.enabled) {
        return null;
    }
    const slot = latestScheduleSlot(schedule, now);
    if (slot === null) {
        return null;
    }
    const slotMs = slot.getTime();
    if (slotMs < Date.parse(schedule.armedAt)) {
        return null;
    }
    if (lastSlot !== null && slotMs <= Date.parse(lastSlot)) {
        return null;
    }
    const late = now.getTime() - slotMs;
    return {
        kind: late > CYCLE_SCHEDULE_CATCH_UP_MS ? "missed" : "fire",
        slot,
    };
}
