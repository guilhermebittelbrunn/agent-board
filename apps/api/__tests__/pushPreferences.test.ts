import {
    DEFAULT_NOTIFICATION_PREFERENCES,
    type NotificationQuietHours,
    resolveNotificationPreferences,
} from "@repo/sdk/src/types";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { logEventMock } = vi.hoisted(() => ({ logEventMock: vi.fn() }));

vi.mock("@repo/shared/utils/helpers/log", () => ({
    logEvent: logEventMock,
}));

const { acceptsPush, isQuietAt } = await import(
    "@/(shared)/lib/push-preferences"
);

const quiet = (
    start: string,
    end: string,
    timeZone = "America/Sao_Paulo"
): NotificationQuietHours => ({ enabled: true, start, end, timeZone });

// Sao Paulo is UTC-3 all year.
const inSaoPaulo = (clock: string) =>
    new Date(`2026-12-10T${clock}:00.000-03:00`);

beforeEach(() => {
    vi.clearAllMocks();
});

describe("isQuietAt", () => {
    it.each([
        ["13:00", "14:00", "12:59", false],
        ["13:00", "14:00", "13:00", true],
        ["13:00", "14:00", "13:59", true],
        ["13:00", "14:00", "14:00", false],
        ["22:00", "07:00", "21:59", false],
        ["22:00", "07:00", "22:00", true],
        ["22:00", "07:00", "00:00", true],
        ["22:00", "07:00", "06:59", true],
        ["22:00", "07:00", "07:00", false],
    ])("%s to %s at %s is %s", (start, end, clock, expected) => {
        expect(isQuietAt(quiet(start, end), inSaoPaulo(clock))).toBe(expected);
    });

    it("is never quiet when off", () => {
        expect(
            isQuietAt(
                { ...quiet("00:00", "23:59"), enabled: false },
                inSaoPaulo("12:00")
            )
        ).toBe(false);
    });

    it("reads the same instant on each person's clock", () => {
        const instant = new Date("2026-12-10T02:00:00.000Z");

        expect(isQuietAt(quiet("22:00", "07:00"), instant)).toBe(true);
        expect(isQuietAt(quiet("22:00", "07:00", "Asia/Tokyo"), instant)).toBe(
            false
        );
    });

    it("follows the wall clock across daylight saving", () => {
        const newYork = (start: string, end: string) =>
            quiet(start, end, "America/New_York");

        // 01:30 happens twice on the way back.
        for (const instant of ["2026-11-01T05:30Z", "2026-11-01T06:30Z"]) {
            expect(
                isQuietAt(newYork("01:00", "02:00"), new Date(instant))
            ).toBe(true);
        }
        // 02:00 does not exist on the way forward: the clock reads 03:00.
        expect(
            isQuietAt(newYork("03:00", "04:00"), new Date("2026-03-08T07:00Z"))
        ).toBe(true);
    });
});

describe("acceptsPush", () => {
    const preferences = (stored: Record<string, unknown>) =>
        resolveNotificationPreferences(stored);

    it.each([
        [{ pr_opened: true, push: { pr_opened: true } }, true],
        [{ pr_opened: true, push: { pr_opened: false } }, false],
        [{ pr_opened: false, push: { pr_opened: true } }, false],
        [{ pr_opened: false, push: { pr_opened: false } }, false],
    ])("needs both switches: %j", (stored, expected) => {
        expect(
            acceptsPush(preferences(stored), "pr_opened", inSaoPaulo("12:00"))
        ).toBe(expected);
    });

    it("lets the push out and logs when the saved zone is unknown", () => {
        const stored = {
            ...DEFAULT_NOTIFICATION_PREFERENCES,
            quietHours: quiet("00:00", "23:59", "Mars/Olympus"),
        };

        expect(acceptsPush(stored, "stage_failed", inSaoPaulo("12:00"))).toBe(
            true
        );
        expect(logEventMock).toHaveBeenCalledWith(
            "push",
            "quiet-hours-invalid",
            { reason: "RangeError" }
        );
    });
});
