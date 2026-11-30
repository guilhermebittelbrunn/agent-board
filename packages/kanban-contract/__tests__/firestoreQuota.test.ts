import { describe, expect, it } from "vitest";
import { nextFirestoreQuotaReset } from "../src/firestoreQuota";

const reset = (iso: string) =>
    nextFirestoreQuotaReset(new Date(iso)).toISOString();

describe("nextFirestoreQuotaReset", () => {
    it("is 08:00 UTC of the next Pacific day in winter", () => {
        expect(reset("2026-11-29T19:17:00.000Z")).toBe(
            "2026-11-30T08:00:00.000Z"
        );
    });

    it("is 07:00 UTC in US summer time", () => {
        expect(reset("2026-07-10T12:00:00.000Z")).toBe(
            "2026-07-11T07:00:00.000Z"
        );
    });

    it("still belongs to the previous Pacific day before 08:00 UTC in winter", () => {
        expect(reset("2026-11-30T03:00:00.000Z")).toBe(
            "2026-11-30T08:00:00.000Z"
        );
    });

    it("moves to the next day when it is exactly midnight in the Pacific", () => {
        expect(reset("2026-11-30T08:00:00.000Z")).toBe(
            "2026-12-01T08:00:00.000Z"
        );
    });

    it("uses the new offset on the day summer time starts", () => {
        expect(reset("2026-03-08T12:00:00.000Z")).toBe(
            "2026-03-09T07:00:00.000Z"
        );
    });

    it("uses the new offset on the day summer time ends", () => {
        expect(reset("2026-11-01T12:00:00.000Z")).toBe(
            "2026-11-02T08:00:00.000Z"
        );
    });

    it("uses the summer offset on the evening before summer time starts", () => {
        expect(reset("2026-03-07T20:00:00.000Z")).toBe(
            "2026-03-08T08:00:00.000Z"
        );
    });
});
