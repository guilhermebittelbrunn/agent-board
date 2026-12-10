import type { CycleScheduleLastRunDTO } from "@repo/sdk/src/types";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

/** The last scheduled time in words; a refusal says why when the code has copy. */
export function lastRunText(
    lastRun: CycleScheduleLastRunDTO,
    boardsDictionary: BoardsDictionary,
    apiErrors: Record<string, string>,
    formatDateTime: (iso: string) => string
): string {
    const lastCopy = boardsDictionary.settings.cycle.last;
    const date = formatDateTime(lastRun.slot);
    if (lastRun.outcome !== "refused") {
        return fillMessage(lastCopy[lastRun.outcome], { date });
    }
    const reason = lastRun.code === null ? undefined : apiErrors[lastRun.code];
    return fillMessage(reason ? lastCopy.refused : lastCopy.refusedUnknown, {
        date,
        reason,
    });
}
