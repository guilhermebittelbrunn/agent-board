import { describe, expect, it } from "vitest";
import { machineSystemOf } from "@/shared/lib/machineSystem";

describe("machineSystemOf", () => {
    it.each([
        ["Mozilla/5.0 (Windows NT 10.0; Win64; x64)", "windows"],
        ["Mozilla/5.0 (X11; Linux x86_64)", "linux"],
        ["Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:140.0)", "linux"],
        ["Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", "macos"],
        ["Mozilla/5.0 (Linux; Android 14; Pixel 8) Mobile", "macos"],
        ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", "macos"],
        ["Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X)", "macos"],
        ["", "macos"],
    ])("reads %s as %s", (userAgent, system) => {
        expect(machineSystemOf(userAgent)).toBe(system);
    });
});
