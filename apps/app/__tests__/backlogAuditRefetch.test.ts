import { describe, expect, it } from "vitest";
import {
    ACTIVE_AUDIT_REFETCH_MS,
    backlogAuditRefetchInterval,
    OPEN_PULL_REQUEST_REFETCH_MS,
} from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/backlogAuditRefetch";

const FIFTEEN_SECONDS_MS = 15_000;
const ONE_MINUTE_MS = 60_000;

describe("backlogAuditRefetchInterval", () => {
    it("polls every 15 seconds while the audit is queued or running", () => {
        expect(backlogAuditRefetchInterval({ status: "queued" })).toBe(
            ACTIVE_AUDIT_REFETCH_MS
        );
        expect(backlogAuditRefetchInterval({ status: "running" })).toBe(
            FIFTEEN_SECONDS_MS
        );
    });

    it("polls every minute while the pull request is open", () => {
        expect(backlogAuditRefetchInterval({ status: "pr_open" })).toBe(
            OPEN_PULL_REQUEST_REFETCH_MS
        );
        expect(OPEN_PULL_REQUEST_REFETCH_MS).toBe(ONE_MINUTE_MS);
    });

    it("stops when the audit settled, was never made or is not read yet", () => {
        expect(backlogAuditRefetchInterval({ status: "finished" })).toBe(false);
        expect(backlogAuditRefetchInterval({ status: "failed" })).toBe(false);
        expect(backlogAuditRefetchInterval(null)).toBe(false);
        expect(backlogAuditRefetchInterval(undefined)).toBe(false);
    });
});
