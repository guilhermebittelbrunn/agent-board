import { beforeEach, describe, expect, it, vi } from "vitest";
import {
    clearDraftText,
    readDraftText,
    storeDraftText,
} from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/newSpecDraftStorage";

describe("new task draft storage", () => {
    beforeEach(() => {
        window.localStorage.clear();
        vi.restoreAllMocks();
    });

    it("keeps one text per board", () => {
        storeDraftText("a", "first");
        storeDraftText("b", "second");
        expect(readDraftText("a")).toBe("first");
        expect(readDraftText("b")).toBe("second");
    });

    it("removes the key when the text is blank", () => {
        storeDraftText("a", "first");
        storeDraftText("a", "   ");
        expect(readDraftText("a")).toBeNull();
    });

    it("clears a stored draft", () => {
        storeDraftText("a", "first");
        clearDraftText("a");
        expect(readDraftText("a")).toBeNull();
    });

    it("does not throw when the storage fails", () => {
        vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
            throw new Error("quota");
        });
        vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
            throw new Error("blocked");
        });
        expect(() => storeDraftText("a", "text")).not.toThrow();
        expect(readDraftText("a")).toBeNull();
    });
});
