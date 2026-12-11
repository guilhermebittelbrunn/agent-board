/** biome-ignore-all lint/style/noMagicNumbers: days, offsets and instants are the fixtures of these cases; naming each one would hide what the case proves. */
import { describe, expect, it } from "vitest";
import {
    CYCLE_SCHEDULE_CATCH_UP_MS,
    cycleScheduleInputSchema,
    dueScheduleSlot,
    latestScheduleSlot,
    nextScheduleSlot,
    zonedInstant,
} from "../src/cycleSchedule";

const SP = "America/Sao_Paulo";
const WEEKDAYS = [1, 2, 3, 4, 5];

describe("zonedInstant", () => {
    it("converts local time in zones with and without an offset", () => {
        expect(zonedInstant("2026-12-08", "22:00", SP).toISOString()).toBe(
            "2026-12-09T01:00:00.000Z"
        );
        expect(zonedInstant("2026-12-08", "22:00", "UTC").toISOString()).toBe(
            "2026-12-08T22:00:00.000Z"
        );
    });

    it("follows the daylight saving offset on both sides of the change", () => {
        const ny = "America/New_York";
        expect(zonedInstant("2026-03-07", "22:00", ny).toISOString()).toBe(
            "2026-03-08T03:00:00.000Z"
        );
        expect(zonedInstant("2026-03-09", "22:00", ny).toISOString()).toBe(
            "2026-03-10T02:00:00.000Z"
        );
    });
});

describe("schedule slots", () => {
    const clock = { time: "22:00", days: WEEKDAYS, timeZone: SP };

    it("skips days outside the schedule, looking back up to a week", () => {
        // 2026-12-06 is a Sunday; Friday 12-04 22:00 SP is the latest slot.
        const slot = latestScheduleSlot(
            clock,
            new Date("2026-12-06T15:00:00Z")
        );
        expect(slot?.toISOString()).toBe("2026-12-05T01:00:00.000Z");
        expect(
            latestScheduleSlot(
                { ...clock, days: [3] },
                new Date("2026-12-08T15:00:00Z")
            )?.toISOString()
        ).toBe("2026-12-03T01:00:00.000Z");
    });

    it("takes today's slot only once its time has passed", () => {
        expect(
            latestScheduleSlot(
                clock,
                new Date("2026-12-08T00:59:00Z")
            )?.toISOString()
        ).toBe("2026-12-05T01:00:00.000Z");
        expect(
            latestScheduleSlot(
                clock,
                new Date("2026-12-09T01:00:00Z")
            )?.toISOString()
        ).toBe("2026-12-09T01:00:00.000Z");
    });

    it("finds the next slot after now", () => {
        expect(
            nextScheduleSlot(
                clock,
                new Date("2026-12-08T22:40:00Z")
            )?.toISOString()
        ).toBe("2026-12-09T01:00:00.000Z");
        expect(
            nextScheduleSlot(
                clock,
                new Date("2026-12-05T12:00:00Z")
            )?.toISOString()
        ).toBe("2026-12-08T01:00:00.000Z");
    });
});

describe("dueScheduleSlot", () => {
    const schedule = {
        enabled: true,
        time: "22:00",
        days: WEEKDAYS,
        timeZone: SP,
        armedAt: "2026-12-07T12:00:00.000Z",
    };
    const slot = "2026-12-09T01:00:00.000Z";
    const at = (offsetMs: number) => new Date(Date.parse(slot) + offsetMs);

    it("is null while off", () => {
        expect(
            dueScheduleSlot({
                schedule: { ...schedule, enabled: false },
                lastSlot: null,
                now: at(60_000),
            })
        ).toBeNull();
    });

    it("ignores slots before the schedule was armed", () => {
        expect(
            dueScheduleSlot({
                schedule: { ...schedule, armedAt: "2026-12-09T02:00:00.000Z" },
                lastSlot: null,
                now: at(3_600_000 + 60_000),
            })
        ).toBeNull();
    });

    it("ignores a slot already taken", () => {
        expect(
            dueScheduleSlot({ schedule, lastSlot: slot, now: at(60_000) })
        ).toBeNull();
    });

    it("fires within the catch-up window and records a miss after it", () => {
        expect(
            dueScheduleSlot({ schedule, lastSlot: null, now: at(60_000) })
        ).toEqual({ kind: "fire", slot: new Date(slot) });
        expect(
            dueScheduleSlot({
                schedule,
                lastSlot: null,
                now: at(CYCLE_SCHEDULE_CATCH_UP_MS),
            })?.kind
        ).toBe("fire");
        expect(
            dueScheduleSlot({
                schedule,
                lastSlot: null,
                now: at(CYCLE_SCHEDULE_CATCH_UP_MS + 1),
            })?.kind
        ).toBe("missed");
    });
});

describe("cycleScheduleInputSchema", () => {
    const valid = {
        enabled: true,
        time: "22:00",
        days: WEEKDAYS,
        specCount: 3,
        timeZone: SP,
        options: { until: "pull_request", concurrency: 1, onFailure: "skip" },
    };

    it("accepts a complete schedule", () => {
        expect(cycleScheduleInputSchema.safeParse(valid).success).toBe(true);
    });

    it.each([
        ["time 24:00", { time: "24:00" }],
        ["time 7:5", { time: "7:5" }],
        ["no days", { days: [] }],
        ["repeated days", { days: [1, 1] }],
        ["day 8", { days: [8] }],
        ["zero specs", { specCount: 0 }],
        ["eleven specs", { specCount: 11 }],
        ["bad zone", { timeZone: "Mars/Base" }],
        ["extra key", { extra: true }],
    ])("rejects %s", (_name, patch) => {
        expect(
            cycleScheduleInputSchema.safeParse({ ...valid, ...patch }).success
        ).toBe(false);
    });
});
