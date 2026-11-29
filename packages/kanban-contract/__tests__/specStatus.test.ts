import { describe, expect, it } from "vitest";
import {
    isKnownSpecStatus,
    isSpecDelivered,
    SPEC_STATUSES,
} from "../src/specStatus";

describe("isKnownSpecStatus", () => {
    it("accepts every status of the lifecycle", () => {
        for (const status of SPEC_STATUSES) {
            expect(isKnownSpecStatus(status)).toBe(true);
        }
    });

    it("refuses anything else", () => {
        expect(isKnownSpecStatus("shipped")).toBe(false);
        expect(isKnownSpecStatus("")).toBe(false);
    });
});

describe("isSpecDelivered", () => {
    it("compares with the delivered status", () => {
        expect(isSpecDelivered("done", "done")).toBe(true);
        expect(isSpecDelivered("approved", "done")).toBe(false);
        expect(isSpecDelivered("shipped", "shipped")).toBe(true);
    });
});
