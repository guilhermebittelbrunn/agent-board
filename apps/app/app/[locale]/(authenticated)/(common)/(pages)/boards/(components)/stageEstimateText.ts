import type { StageDurationEstimate } from "@repo/kanban-contract";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

const MS_PER_MINUTE = 60_000;
const MINUTES_PER_HOUR = 60;

function roundedMinutes(ms: number): number {
    return Math.max(1, Math.round(ms / MS_PER_MINUTE));
}

function formatMinutes(
    minutes: number,
    units: BoardsDictionary["trigger"]["estimate"]["units"]
): string {
    if (minutes < MINUTES_PER_HOUR) {
        return fillMessage(units.minutes, { m: minutes });
    }
    const hours = Math.floor(minutes / MINUTES_PER_HOUR);
    const rest = minutes % MINUTES_PER_HOUR;
    return rest === 0
        ? fillMessage(units.hours, { h: hours })
        : fillMessage(units.hoursMinutes, { h: hours, m: rest });
}

/** The "usually takes" phrase of a stage; `null` when the estimate has no range. */
export function formatEstimate(
    estimate: Pick<StageDurationEstimate, "medianMs" | "p80Ms">,
    boardsDictionary: BoardsDictionary
): string | null {
    if (estimate.medianMs === null || estimate.p80Ms === null) {
        return null;
    }
    const copy = boardsDictionary.trigger.estimate;
    const from = roundedMinutes(estimate.medianMs);
    const to = roundedMinutes(estimate.p80Ms);
    if (from === to) {
        return fillMessage(copy.about, {
            value: formatMinutes(from, copy.units),
        });
    }
    if (to < MINUTES_PER_HOUR) {
        return fillMessage(copy.rangeMinutes, { from, to });
    }
    return fillMessage(copy.range, {
        from: formatMinutes(from, copy.units),
        to: formatMinutes(to, copy.units),
    });
}
