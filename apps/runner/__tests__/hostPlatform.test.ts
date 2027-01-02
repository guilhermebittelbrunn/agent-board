import { describe, expect, it } from "vitest";
import { isWsl } from "../src/hostPlatform.ts";

describe("isWsl", () => {
    it("recognises WSL by the kernel release or by the distro variable", () => {
        expect(isWsl("linux", "5.15.167.4-microsoft-standard-WSL2", {})).toBe(
            true
        );
        expect(
            isWsl("linux", "6.8.0-generic", { WSL_DISTRO_NAME: "Ubuntu" })
        ).toBe(true);
    });

    it("is false on a plain Linux and outside Linux", () => {
        expect(isWsl("linux", "6.8.0-generic", {})).toBe(false);
        expect(isWsl("darwin", "25.0.0", { WSL_DISTRO_NAME: "Ubuntu" })).toBe(
            false
        );
    });
});
