import { afterEach, describe, expect, it, vi } from "vitest";
import {
    readDetailHistoryCollapsed,
    storeDetailHistoryCollapsed,
} from "@/shared/lib/detailHistoryPreference";

afterEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
});

describe("detail history preference", () => {
    it("starts expanded", () => {
        expect(readDetailHistoryCollapsed()).toBe(false);
    });

    it("keeps what was stored", () => {
        storeDetailHistoryCollapsed(true);
        expect(readDetailHistoryCollapsed()).toBe(true);

        storeDetailHistoryCollapsed(false);
        expect(readDetailHistoryCollapsed()).toBe(false);
    });

    it("notifies subscribers of the change", () => {
        const listener = vi.fn();
        window.addEventListener("agent-board:detail-history-change", listener);

        storeDetailHistoryCollapsed(true);

        expect(listener).toHaveBeenCalledOnce();
        window.removeEventListener(
            "agent-board:detail-history-change",
            listener
        );
    });

    it("falls back to expanded when the storage is blocked", () => {
        vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
            throw new Error("blocked");
        });
        vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new Error("blocked");
        });

        expect(readDetailHistoryCollapsed()).toBe(false);
        expect(() => storeDetailHistoryCollapsed(true)).not.toThrow();
    });
});
