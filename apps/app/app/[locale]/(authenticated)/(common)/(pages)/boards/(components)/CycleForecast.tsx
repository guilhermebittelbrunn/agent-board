"use client";

import { zonedDateKey } from "@repo/kanban-contract";
import {
    useFormatDisplayDateTime,
    useFormatDisplayTime,
} from "@/shared/lib/formatDisplayDateTime";
import { useDisplayTimeZone } from "@/shared/providers/DisplayTimeZoneProvider";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import type { CycleForecastRange } from "./cycleForecastOf";

const MS_PER_MINUTE = 60_000;

/** Finish window of a running cycle, in the display zone, with the assumption behind it. */
export function CycleForecast({
    forecast,
    boardsDictionary,
    now = new Date(),
}: {
    forecast: CycleForecastRange;
    boardsDictionary: BoardsDictionary;
    now?: Date;
}) {
    const copy = boardsDictionary.cycles.detail.progress.forecast;
    const timeZone =
        useDisplayTimeZone() ??
        Intl.DateTimeFormat().resolvedOptions().timeZone;
    const formatTime = useFormatDisplayTime();
    const formatDateTime = useFormatDisplayDateTime();

    const today = zonedDateKey(now, timeZone);
    const show = (iso: string) =>
        zonedDateKey(new Date(iso), timeZone) === today
            ? formatTime(iso)
            : formatDateTime(iso);
    const sameMinute =
        Math.floor(Date.parse(forecast.fromIso) / MS_PER_MINUTE) ===
        Math.floor(Date.parse(forecast.toIso) / MS_PER_MINUTE);

    return (
        <div className="flex flex-col gap-0.5">
            <p className="text-sm tabular-nums">
                {sameMinute
                    ? fillMessage(copy.about, { time: show(forecast.fromIso) })
                    : fillMessage(copy.range, {
                          from: show(forecast.fromIso),
                          to: show(forecast.toIso),
                      })}
            </p>
            <p className="text-muted-foreground text-xs">{copy.hint}</p>
        </div>
    );
}
