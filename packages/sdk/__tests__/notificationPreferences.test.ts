import { describe, expect, it } from "vitest";
import {
    DEFAULT_NOTIFICATION_PREFERENCES,
    NOTIFICATION_TYPES,
    resolveNotificationPreferences,
} from "../src/types/notification/notification";

const PUSH_BY_DEFAULT = [
    "stage_failed",
    "waiting_input",
    "pr_conflict",
    "cycle_finished",
];

describe("resolveNotificationPreferences", () => {
    it("reads nothing stored as the defaults, with push on for four types", () => {
        const resolved = resolveNotificationPreferences(undefined);

        expect(resolved).toEqual(DEFAULT_NOTIFICATION_PREFERENCES);
        expect(
            NOTIFICATION_TYPES.filter((type) => resolved.push[type])
        ).toEqual(PUSH_BY_DEFAULT);
    });

    it("gives a saved account without push the defaults and keeps what it turned off", () => {
        const resolved = resolveNotificationPreferences({
            ...Object.fromEntries(
                NOTIFICATION_TYPES.map((type) => [type, true])
            ),
            cycle_finished: false,
            browser: true,
        });

        expect(resolved.cycle_finished).toBe(false);
        expect(resolved.card_moved).toBe(true);
        expect(resolved.browser).toBe(true);
        expect(resolved.push).toEqual(DEFAULT_NOTIFICATION_PREFERENCES.push);
    });

    it("keeps a partial push map", () => {
        const resolved = resolveNotificationPreferences({
            push: { pr_opened: true, stage_failed: false },
        });

        expect(resolved.push.pr_opened).toBe(true);
        expect(resolved.push.stage_failed).toBe(false);
        expect(resolved.push.waiting_input).toBe(true);
    });

    it.each([
        { push: "yes", quietHours: 3 },
        { push: [], quietHours: { enabled: true, start: "22:00" } },
    ])("falls back on a malformed group: %j", (stored) => {
        const resolved = resolveNotificationPreferences(stored);

        expect(resolved.push).toEqual(DEFAULT_NOTIFICATION_PREFERENCES.push);
        expect(resolved.quietHours).toEqual(
            DEFAULT_NOTIFICATION_PREFERENCES.quietHours
        );
    });

    it("never hands out the default objects themselves", () => {
        const resolved = resolveNotificationPreferences(null);

        expect(resolved.push).not.toBe(DEFAULT_NOTIFICATION_PREFERENCES.push);
        expect(resolved.quietHours).not.toBe(
            DEFAULT_NOTIFICATION_PREFERENCES.quietHours
        );
    });
});
