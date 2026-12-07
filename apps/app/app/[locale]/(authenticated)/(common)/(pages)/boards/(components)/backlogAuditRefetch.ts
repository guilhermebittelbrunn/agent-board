import type { BacklogAuditDTO } from "@repo/sdk/src/types";

/** How often the audit is read while it waits for a runner or runs. */
export const ACTIVE_AUDIT_REFETCH_MS = 15_000;
/** How often it is read while its pull request is open: the API reads GitHub at most once a minute. */
export const OPEN_PULL_REQUEST_REFETCH_MS = 60_000;

/** The `refetchInterval` of the audit query: polls only while the audit is not settled. */
export function backlogAuditRefetchInterval(
    audit: Pick<BacklogAuditDTO, "status"> | null | undefined
): number | false {
    if (audit?.status === "queued" || audit?.status === "running") {
        return ACTIVE_AUDIT_REFETCH_MS;
    }
    return audit?.status === "pr_open" ? OPEN_PULL_REQUEST_REFETCH_MS : false;
}
