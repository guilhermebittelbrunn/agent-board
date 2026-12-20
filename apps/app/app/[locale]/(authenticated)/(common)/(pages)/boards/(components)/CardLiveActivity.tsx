"use client";

import { cn } from "@repo/design-system/lib/utils";
import type { CardDTO, CardLiveActivityDTO } from "@repo/sdk/src/types";
import { useNow } from "@/shared/hooks/useNow";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

const AGO_TICK_MS = 30_000;
const MINUTE_MS = 60_000;
const HOUR_MINUTES = 60;

type LiveActivityCopy = BoardsDictionary["board"]["card"]["liveActivity"];

export function liveActivityAgo(
    atMs: number,
    nowMs: number,
    copy: LiveActivityCopy
): string {
    const minutes = Math.floor((nowMs - atMs) / MINUTE_MS);
    if (minutes < 1) {
        return copy.now;
    }
    if (minutes < HOUR_MINUTES) {
        return fillMessage(copy.minutes, { minutes });
    }
    return fillMessage(copy.hours, {
        hours: Math.floor(minutes / HOUR_MINUTES),
    });
}

type CardLiveActivityProps = {
    card: CardDTO;
    boardsDictionary: BoardsDictionary;
    className?: string;
};

export function CardLiveActivity({
    card,
    boardsDictionary,
    className,
}: CardLiveActivityProps) {
    const activity = card.liveActivity;
    if (!activity || activity.runId !== card.activeRunId) {
        return null;
    }
    return (
        <LiveActivityLine
            activity={activity}
            boardsDictionary={boardsDictionary}
            className={className}
        />
    );
}

function LiveActivityLine({
    activity,
    boardsDictionary,
    className,
}: {
    activity: CardLiveActivityDTO;
    boardsDictionary: BoardsDictionary;
    className?: string;
}) {
    const nowMs = useNow(AGO_TICK_MS);
    const liveCopy = boardsDictionary.board.card.liveActivity;
    const subagentLabel = boardsDictionary.cardDetail.runs.session.subagent;
    const fullText = `${activity.subagent ? `${subagentLabel} · ` : ""}${activity.name}${activity.detail === "" ? "" : ` ${activity.detail}`}`;

    return (
        <p
            className={cn(
                "flex min-w-0 items-baseline gap-1.5 text-muted-foreground text-xs",
                className
            )}
        >
            <span className="sr-only">{liveCopy.label}</span>
            <span
                className="min-w-0 flex-1 truncate font-mono text-[11px]"
                title={fullText}
                translate="no"
            >
                {activity.subagent ? `${subagentLabel} · ` : null}
                <span className="font-medium text-foreground/80">
                    {activity.name}
                </span>
                {activity.detail === "" ? null : ` ${activity.detail}`}
            </span>
            <time
                className="shrink-0 tabular-nums"
                dateTime={activity.at}
                suppressHydrationWarning
            >
                {liveActivityAgo(Date.parse(activity.at), nowMs, liveCopy)}
            </time>
        </p>
    );
}
