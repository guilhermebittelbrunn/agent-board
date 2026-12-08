import { describe, expect, it } from "vitest";
import { isKitOutdated, KIT_VERSION, parseKitVersion } from "../src/kit";

const MAX_DIGITS_VERSION = 123_456;

describe("parseKitVersion", () => {
    it.each([
        ["1\n", 1],
        [" 2 ", 2],
        ["123456", MAX_DIGITS_VERSION],
    ])("reads %j as %i", (text, expected) => {
        expect(parseKitVersion(text)).toBe(expected);
    });

    it.each(["0", "-1", "abc", "", "1.5", "1234567"])("refuses %j", (text) => {
        expect(parseKitVersion(text)).toBeNull();
    });
});

describe("isKitOutdated", () => {
    it("treats a missing version and a lower one as outdated", () => {
        expect(isKitOutdated(null)).toBe(true);
        expect(isKitOutdated(KIT_VERSION - 1)).toBe(true);
    });

    it("accepts the current and a higher version", () => {
        expect(isKitOutdated(KIT_VERSION)).toBe(false);
        expect(isKitOutdated(KIT_VERSION + 1)).toBe(false);
    });
});
