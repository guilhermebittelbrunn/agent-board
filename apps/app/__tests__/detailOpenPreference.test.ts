import { beforeEach, describe, expect, it, vi } from "vitest";
import {
    readDetailOpenMode,
    storeDetailOpenMode,
} from "@/shared/lib/detailOpenPreference";

describe("detail open preference", () => {
    beforeEach(() => {
        window.localStorage.clear();
    });

    it("defaults to the full page", () => {
        expect(readDetailOpenMode()).toBe("page");
    });

    it("falls back to the full page for an unknown stored value", () => {
        window.localStorage.setItem("agent-board:detail-open-mode", "drawer");
        expect(readDetailOpenMode()).toBe("page");
    });

    it("stores the mode and notifies listeners", () => {
        const listener = vi.fn();
        window.addEventListener(
            "agent-board:detail-open-mode-change",
            listener
        );
        storeDetailOpenMode("panel");
        expect(readDetailOpenMode()).toBe("panel");
        expect(listener).toHaveBeenCalledTimes(1);
    });
});
