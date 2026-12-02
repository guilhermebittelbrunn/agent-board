import { describe, expect, it } from "vitest";
import { isApplePlatform } from "@/shared/lib/shortcutPlatform";

describe("isApplePlatform", () => {
    it.each([
        "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15",
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)",
        "Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)",
    ])("is true for %s", (userAgent) => {
        expect(isApplePlatform(userAgent)).toBe(true);
    });

    it.each([
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0",
        "Mozilla/5.0 (X11; Linux x86_64) Firefox/121.0",
        "Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/120.0",
        "",
    ])("is false for %j", (userAgent) => {
        expect(isApplePlatform(userAgent)).toBe(false);
    });
});
