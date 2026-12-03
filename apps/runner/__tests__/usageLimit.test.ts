import { describe, expect, it } from "vitest";
import { readUsageLimit } from "../src/usage-limit.ts";

const NOW = new Date("2026-12-02T15:00:00.000Z");
const SAO_PAULO = "America/Sao_Paulo";
const UTC = "UTC";
const MS_PER_SECOND = 1000;
const ONE_HOUR_SECONDS = 3600;
const SIXTY_SECONDS = 60;
const ONE_HOUR_MS = 3_600_000;
const NINE_DAYS_SECONDS = 777_600;

const resetOf = (text: string, now = NOW, zone = UTC) =>
    readUsageLimit(text, now, zone)?.resetAt;

describe("readUsageLimit recognizes the subscription's limit", () => {
    it.each([
        "You've hit your session limit · resets 3:45pm",
        "You've hit your weekly limit · resets Mon 12:00am",
        "You've hit your Opus limit · resets 3:45pm",
        "You've hit your Sonnet limit · resets 3:45pm",
        "You've hit your limit · resets 3pm (America/Sao_Paulo)",
        "Claude AI usage limit reached|1796000000",
        "5-hour limit reached ∙ resets 3am",
        "You're out of extra usage",
    ])("%s", (text) => {
        expect(readUsageLimit(text, NOW, UTC)).not.toBeNull();
    });

    it.each([
        "Server is temporarily limiting requests (not your usage limit)",
        "You've hit your spend limit",
        "Your organization has reached its monthly spend limit",
        "All tests passed",
        "",
    ])("ignores %j", (text) => {
        expect(readUsageLimit(text, NOW, UTC)).toBeNull();
    });
});

describe("readUsageLimit reset time", () => {
    it("reads an epoch in seconds after the pipe", () => {
        const epoch =
            Math.floor(NOW.getTime() / MS_PER_SECOND) + ONE_HOUR_SECONDS;

        expect(resetOf(`Claude AI usage limit reached|${epoch}`)).toBe(
            new Date(epoch * MS_PER_SECOND).toISOString()
        );
    });

    it("reads an epoch in milliseconds", () => {
        const epoch = NOW.getTime() + ONE_HOUR_MS;

        expect(resetOf(`Claude AI usage limit reached|${epoch}`)).toBe(
            new Date(epoch).toISOString()
        );
    });

    it("takes a clock time ahead today", () => {
        expect(resetOf("You've hit your session limit · resets 3:45pm")).toBe(
            "2026-12-02T15:45:00.000Z"
        );
    });

    it("takes tomorrow when the clock time already passed today", () => {
        expect(resetOf("You've hit your limit · resets 3am")).toBe(
            "2026-12-03T03:00:00.000Z"
        );
        expect(resetOf("You've hit your limit · resets 3pm")).toBe(
            "2026-12-03T15:00:00.000Z"
        );
    });

    it("reads 24-hour times and the 12 o'clock edges", () => {
        expect(resetOf("limit reached ∙ resets 17:30")).toBe(
            "2026-12-02T17:30:00.000Z"
        );
        expect(resetOf("You've hit your limit · resets 12:00am")).toBe(
            "2026-12-03T00:00:00.000Z"
        );
        expect(resetOf("You've hit your limit · resets 12:30pm")).toBe(
            "2026-12-03T12:30:00.000Z"
        );
    });

    it("takes the next occurrence of the weekday", () => {
        expect(
            resetOf("You've hit your weekly limit · resets Mon 12:00am")
        ).toBe("2026-12-07T00:00:00.000Z");
        expect(
            resetOf("You've hit your weekly limit · resets Wed 6:00pm")
        ).toBe("2026-12-02T18:00:00.000Z");
    });

    it('reads the older message that says "will reset at"', () => {
        expect(
            resetOf(
                "Claude usage limit reached. Your limit will reset at 3pm (America/Santiago).",
                NOW,
                UTC
            )
        ).toBe("2026-12-02T18:00:00.000Z");
        expect(resetOf("You've hit your limit · resets 3:45pm")).toBe(
            "2026-12-02T15:45:00.000Z"
        );
    });

    it("uses the zone in parentheses over the machine's", () => {
        expect(
            resetOf(
                "You've hit your limit · resets 3pm (America/Sao_Paulo)",
                NOW,
                UTC
            )
        ).toBe("2026-12-02T18:00:00.000Z");
    });

    it("uses the machine's zone when there is none, or the one given is not valid", () => {
        expect(
            resetOf("You've hit your limit · resets 3pm", NOW, SAO_PAULO)
        ).toBe("2026-12-02T18:00:00.000Z");
        expect(
            resetOf(
                "You've hit your limit · resets 3pm (Nowhere/Land)",
                NOW,
                SAO_PAULO
            )
        ).toBe("2026-12-02T18:00:00.000Z");
    });

    it("gives no time when the message has none", () => {
        expect(resetOf("You're out of extra usage")).toBeNull();
        expect(resetOf("You've hit your limit")).toBeNull();
    });

    it("drops an epoch in the past and one more than eight days ahead", () => {
        const past = Math.floor(NOW.getTime() / MS_PER_SECOND) - SIXTY_SECONDS;
        const far =
            Math.floor(NOW.getTime() / MS_PER_SECOND) + NINE_DAYS_SECONDS;

        expect(resetOf(`Claude AI usage limit reached|${past}`)).toBeNull();
        expect(resetOf(`Claude AI usage limit reached|${far}`)).toBeNull();
    });

    it("keeps the limit but drops the time when the clock text is not a time", () => {
        expect(readUsageLimit("limit reached ∙ resets 99", NOW, UTC)).toEqual({
            resetAt: null,
        });
        expect(
            readUsageLimit("You've hit your limit · resets 13pm", NOW, UTC)
        ).toEqual({ resetAt: null });
    });
});
