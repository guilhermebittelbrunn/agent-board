"use client";

import type { BoardConfig } from "@repo/kanban-contract";
import type {
    CardDTO,
    CycleActivityDTO,
    CycleDTO,
    CycleQueueChangeDTO,
} from "@repo/sdk/src/types";
import type { ReactNode } from "react";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { useFormatDisplayDateTime } from "@/shared/lib/formatDisplayDateTime";
import { ActivityPanel } from "./ActivityPanel";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { SpecInlineMarkdown, type SpecLinkBase } from "./SpecMarkdown";
import { stageColumnName } from "./stageColumnName";

type CycleActivityProps = {
    activity: CycleActivityDTO[];
    queueChanges: CycleQueueChangeDTO[];
    cycle: Pick<CycleDTO, "items">;
    config: Pick<BoardConfig, "stages">;
    boardsDictionary: BoardsDictionary;
    placement?: "aside" | "stacked";
    /** The cards of the cycle; a relative link resolves on the branch of its entry's card. */
    cards: Pick<CardDTO, "slug" | "branch">[];
    /** Repository links on the base branch, for an entry whose card has no branch. */
    links: SpecLinkBase;
};

const HEADING_MARKS = /^#+\s*/;

/** The first line of an update or report: the full text stays on the card. */
export function activityHeadline(markdown: string): string {
    const line =
        markdown
            .split("\n")
            .map((candidate) => candidate.trim())
            .find((candidate) => candidate !== "") ?? "";
    return line.replace(HEADING_MARKS, "");
}

function ActivityEntry({
    where,
    children,
}: {
    where: string;
    children: ReactNode;
}) {
    return (
        <li className="relative flex flex-col gap-0.5">
            <span
                aria-hidden
                className="-left-[18.5px] absolute top-1.5 size-1.5 rounded-full bg-muted-foreground/60 ring-2 ring-background"
            />
            <span className="text-muted-foreground text-xs tabular-nums">
                {where}
            </span>
            <p className="text-pretty break-words text-sm">{children}</p>
        </li>
    );
}

export function CycleActivity({
    activity,
    queueChanges,
    cycle,
    config,
    boardsDictionary,
    placement = "aside",
    cards,
    links,
}: CycleActivityProps) {
    const formatDateTime = useFormatDisplayDateTime();
    const activityCopy = boardsDictionary.cycles.detail.activity;
    const titleOf = new Map(cycle.items.map((item) => [item.slug, item.title]));
    const chronological = [...activity, ...queueChanges].sort((left, right) =>
        left.at.localeCompare(right.at)
    );
    const branchOf = new Map(cards.map((card) => [card.slug, card.branch]));

    return (
        <ActivityPanel
            placement={placement}
            scrollKey={chronological.length}
            title={activityCopy.title}
        >
            {chronological.length === 0 ? (
                <EmptyState description={activityCopy.empty} />
            ) : (
                <ol className="flex flex-col gap-3 border-l pl-4">
                    {chronological.map((entry) => {
                        const spec = titleOf.get(entry.slug) ?? entry.slug;
                        const time = formatDateTime(entry.at);
                        if ("kind" in entry) {
                            return (
                                <ActivityEntry
                                    key={`${entry.at}-${entry.slug}-${entry.kind}`}
                                    where={fillMessage(
                                        activityCopy.whereQueue,
                                        { time, spec }
                                    )}
                                >
                                    {entry.kind === "move"
                                        ? fillMessage(activityCopy.queueMove, {
                                              login: entry.byLogin,
                                              from: entry.from,
                                              to: entry.to,
                                          })
                                        : fillMessage(
                                              activityCopy.queueRemove,
                                              { login: entry.byLogin }
                                          )}
                                </ActivityEntry>
                            );
                        }
                        return (
                            <ActivityEntry
                                key={entry.eventId}
                                where={fillMessage(activityCopy.where, {
                                    time,
                                    spec,
                                    stage:
                                        stageColumnName(
                                            config,
                                            entry.stageKey,
                                            boardsDictionary
                                        ) ?? entry.stageKey,
                                })}
                            >
                                <SpecInlineMarkdown
                                    content={activityHeadline(entry.markdown)}
                                    links={{
                                        ...links,
                                        ref:
                                            branchOf.get(entry.slug) ??
                                            links.ref,
                                    }}
                                />
                            </ActivityEntry>
                        );
                    })}
                </ol>
            )}
        </ActivityPanel>
    );
}
