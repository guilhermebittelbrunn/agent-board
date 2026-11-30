import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
    createActivityFocusListener,
    IDLE_AFTER_MS,
} from "@/shared/lib/activityFocus";

const ONE_SECOND_MS = 1000;

let visibility: DocumentVisibilityState = "visible";
let windowFocused = true;
let reports: (boolean | undefined)[] = [];
let stop: () => void;

beforeEach(() => {
    vi.useFakeTimers();
    visibility = "visible";
    windowFocused = true;
    reports = [];
    vi.spyOn(document, "visibilityState", "get").mockImplementation(
        () => visibility
    );
    vi.spyOn(document, "hasFocus").mockImplementation(() => windowFocused);
    stop = createActivityFocusListener()((focused) => {
        reports.push(focused);
    });
});

afterEach(() => {
    stop();
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe("createActivityFocusListener", () => {
    it("reports unfocused when the tab is hidden, and focused when it shows again", () => {
        visibility = "hidden";
        document.dispatchEvent(new Event("visibilitychange"));
        expect(reports.at(-1)).toBe(false);

        visibility = "visible";
        document.dispatchEvent(new Event("visibilitychange"));
        expect(reports.at(-1)).toBe(true);
    });

    it("reports unfocused when the window loses focus", () => {
        windowFocused = false;
        window.dispatchEvent(new Event("blur"));

        expect(reports.at(-1)).toBe(false);
    });

    it("reports unfocused after 5 minutes without interaction, and focused on the next one", () => {
        vi.advanceTimersByTime(IDLE_AFTER_MS - 1);
        expect(reports).toEqual([]);

        vi.advanceTimersByTime(1);
        expect(reports).toEqual([false]);

        window.dispatchEvent(new Event("pointerdown"));
        expect(reports).toEqual([false, true]);
    });

    it("counts any interaction as activity and restarts the 5 minutes", () => {
        vi.advanceTimersByTime(IDLE_AFTER_MS - ONE_SECOND_MS);
        window.dispatchEvent(new Event("keydown"));
        vi.advanceTimersByTime(IDLE_AFTER_MS - ONE_SECOND_MS);
        expect(reports).toEqual([]);

        vi.advanceTimersByTime(ONE_SECOND_MS);
        expect(reports).toEqual([false]);
    });

    it("stops listening once removed", () => {
        stop();
        visibility = "hidden";
        document.dispatchEvent(new Event("visibilitychange"));
        vi.advanceTimersByTime(IDLE_AFTER_MS);

        expect(reports).toEqual([]);
    });
});
