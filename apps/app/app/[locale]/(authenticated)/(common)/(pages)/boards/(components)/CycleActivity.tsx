"use client";

import type { BoardConfig } from "@repo/kanban-contract";
import type { CycleActivityDTO, CycleDTO } from "@repo/sdk/src/types";
import { useMemo } from "react";
import { useFormatDisplayDateTime } from "@/shared/lib/formatDisplayDateTime";
import { ActivityPanel } from "./ActivityPanel";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { stageColumnName } from "./stageColumnName";

type CycleActivityProps = {
    activity: CycleActivityDTO[];
    cycle: Pick<CycleDTO, "items">;
    config: Pick<BoardConfig, "stages">;
    boardsDictionary: BoardsDictionary;
    placement?: "aside" | "stacked";
};

const HEADING_MARKS = /^#+\s*/;

/** The first line of an update or report, as plain text: the full text stays on the card. */
export function activityHeadline(markdown: string): string {
    const line =
        markdown
            .split("\n")
            .map((candidate) => candidate.trim())
            .find((candidate) => candidate !== "") ?? "";
    return line.replace(HEADING_MARKS, "");
}

export function CycleActivity({
    activity,
    cycle,
    config,
    boardsDictionary,
    placement = "aside",
}: CycleActivityProps) {
    const formatDateTime = useFormatDisplayDateTime();
    const activityCopy = boardsDictionary.cycles.detail.activity;
    const titleOf = new Map(cycle.items.map((item) => [item.slug, item.title]));
    const chronological = useMemo(
        () =>
            [...activity].sort((left, right) =>
                left.at.localeCompare(right.at)
            ),
        [activity]
    );

    return (
        <ActivityPanel
            placement={placement}
            scrollKey={chronological.length}
            title={activityCopy.title}
        >
            {chronological.length === 0 ? (
                <p className="rounded-lg border border-dashed px-4 py-3 text-muted-foreground text-sm">
                    {activityCopy.empty}
                </p>
            ) : (
                <ol className="flex flex-col gap-3 border-l pl-4">
                    {chronological.map((entry) => (
                        <li
                            className="relative flex flex-col gap-0.5"
                            key={entry.eventId}
                        >
                            <span
                                aria-hidden
                                className="-left-[18.5px] absolute top-1.5 size-1.5 rounded-full bg-muted-foreground/60 ring-2 ring-background"
                            />
                            <span className="text-muted-foreground text-xs tabular-nums">
                                {fillMessage(activityCopy.where, {
                                    time: formatDateTime(entry.at),
                                    spec: titleOf.get(entry.slug) ?? entry.slug,
                                    stage:
                                        stageColumnName(
                                            config,
                                            entry.stageKey,
                                            boardsDictionary
                                        ) ?? entry.stageKey,
                                })}
                            </span>
                            <p className="text-pretty break-words text-sm">
                                {activityHeadline(entry.markdown)}
                            </p>
                        </li>
                    ))}
                </ol>
            )}
        </ActivityPanel>
    );
}
