import type { CardRunDTO, RunSessionDTO } from "@repo/sdk/src/types";
import { activeRunRefetchMs } from "./hasActiveRun";

/**
 * The runner sends the end of the session after the run closes, so a run that finished a moment
 * ago still has events on the way until the board reports the session closed.
 */
export const RUN_SESSION_TAIL_WAIT_MS = 300_000;

/** The `refetchInterval` of a run's session: polls while the run lives or its tail may still arrive. */
export function runSessionRefetchInterval(
    run: Pick<CardRunDTO, "status" | "finishedAt">,
    session: Pick<RunSessionDTO, "closed"> | undefined,
    now: number
): number | false {
    if (run.status === "queued" || run.status === "running") {
        return activeRunRefetchMs;
    }
    if (session?.closed || run.finishedAt === null) {
        return false;
    }
    return now - Date.parse(run.finishedAt) < RUN_SESSION_TAIL_WAIT_MS
        ? activeRunRefetchMs
        : false;
}
