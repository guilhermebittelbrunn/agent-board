import { renderHook } from "@testing-library/react";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useExpired } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(hooks)/useExpired";

const START = new Date("2026-12-02T12:00:00.000Z");
const IN_TEN_MINUTES = "2026-12-02T12:10:00.000Z";
const SECOND_MS = 1000;
const TEN_MINUTES_S = 600;

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(START);
});
afterEach(() => {
    vi.useRealTimers();
});

describe("useExpired", () => {
    it("flips at the expiry without re-rendering every second before it", () => {
        let renders = 0;
        const { result } = renderHook(() => {
            renders += 1;
            return useExpired(IN_TEN_MINUTES);
        });
        const rendersAtMount = renders;

        for (let second = 1; second < TEN_MINUTES_S; second += 1) {
            act(() => {
                vi.advanceTimersByTime(SECOND_MS);
            });
        }
        expect(result.current).toBe(false);
        expect(renders).toBe(rendersAtMount);

        act(() => {
            vi.advanceTimersByTime(SECOND_MS);
        });
        expect(result.current).toBe(true);
        expect(renders).toBe(rendersAtMount + 1);
    });

    it("reads a past expiry as expired and nothing as not expired", () => {
        const past = renderHook(() => useExpired("2026-12-02T11:00:00.000Z"));
        act(() => {
            vi.runOnlyPendingTimers();
        });
        expect(past.result.current).toBe(true);

        const none = renderHook(() => useExpired(null));
        expect(none.result.current).toBe(false);
    });

    it("starts over for a new code", () => {
        const { result, rerender } = renderHook(
            ({ expiresAt }) => useExpired(expiresAt),
            { initialProps: { expiresAt: "2026-12-02T11:00:00.000Z" } }
        );
        act(() => {
            vi.runOnlyPendingTimers();
        });
        expect(result.current).toBe(true);

        rerender({ expiresAt: IN_TEN_MINUTES });

        expect(result.current).toBe(false);
    });

    it("treats an unparseable expiry as not expired", () => {
        const { result } = renderHook(() => useExpired("not-a-date"));
        act(() => {
            vi.advanceTimersByTime(TEN_MINUTES_S * SECOND_MS);
        });
        expect(result.current).toBe(false);
    });

    it("keeps an expiry beyond the timer ceiling as not expired", () => {
        const { result } = renderHook(() =>
            useExpired("2027-01-15T12:00:00.000Z")
        );
        act(() => {
            vi.advanceTimersByTime(TEN_MINUTES_S * SECOND_MS);
        });
        expect(result.current).toBe(false);
    });
});
