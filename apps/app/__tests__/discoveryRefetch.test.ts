import { describe, expect, it } from "vitest";
import {
    ACTIVE_DISCOVERY_REFETCH_MS,
    activeDiscoveryRefetchInterval,
    activeDiscoveryRefetchOnFocus,
} from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/discoveryRefetch";

const FIFTEEN_SECONDS_MS = 15_000;

describe("discovery refetch", () => {
    it("polls every 15 seconds while a discovery is queued or running", () => {
        expect(
            activeDiscoveryRefetchInterval([
                { status: "done" },
                { status: "queued" },
            ])
        ).toBe(ACTIVE_DISCOVERY_REFETCH_MS);
        expect(activeDiscoveryRefetchInterval({ status: "running" })).toBe(
            ACTIVE_DISCOVERY_REFETCH_MS
        );
        expect(ACTIVE_DISCOVERY_REFETCH_MS).toBe(FIFTEEN_SECONDS_MS);
    });

    it("does not poll when nothing is live, or before the first read", () => {
        expect(
            activeDiscoveryRefetchInterval([
                { status: "done" },
                { status: "failed" },
            ])
        ).toBe(false);
        expect(activeDiscoveryRefetchInterval([])).toBe(false);
        expect(activeDiscoveryRefetchInterval(undefined)).toBe(false);
    });

    it("reads again on focus only while something is live", () => {
        expect(activeDiscoveryRefetchOnFocus({ status: "running" })).toBe(
            "always"
        );
        expect(activeDiscoveryRefetchOnFocus({ status: "done" })).toBe(false);
    });
});
