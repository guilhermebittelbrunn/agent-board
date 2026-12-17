"use client";

import { Button } from "@repo/design-system/components/ui/button";
import { cn } from "@repo/design-system/lib/utils";
import { useId } from "react";
import { useFormatDisplayDateTime } from "@/shared/lib/formatDisplayDateTime";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import type { InfraPendingItem } from "./infraPendingOf";

type InfraPendingListProps<Item extends InfraPendingItem> = {
    items: Item[];
    boardsDictionary: BoardsDictionary;
    stageName?: (stageKey: string | null) => string | null;
    onToggle?: (item: Item) => void;
    isPending?: boolean;
};

/**
 * The text is the agent's data, so it is shown as plain text, never as markdown or HTML.
 * Without `onToggle` the list is read-only.
 */
export function InfraPendingList<Item extends InfraPendingItem>({
    items,
    boardsDictionary,
    stageName,
    onToggle,
    isPending = false,
}: InfraPendingListProps<Item>) {
    const copy = boardsDictionary.cardDetail.infraPending;
    const formatDateTime = useFormatDisplayDateTime();
    const listId = useId();

    return (
        <ul className="flex flex-col gap-2">
            {items.map((item) => {
                const stage = stageName?.(item.stageKey) ?? null;
                const textId = `${listId}-${item.eventId}-${item.index}`;
                return (
                    <li
                        className="flex items-start justify-between gap-3"
                        key={`${item.eventId}-${item.index}`}
                    >
                        <div className="flex min-w-0 flex-col gap-0.5">
                            <p
                                className={cn(
                                    "whitespace-pre-wrap break-words text-sm",
                                    item.done &&
                                        "text-muted-foreground line-through"
                                )}
                                id={textId}
                            >
                                {item.text}
                            </p>
                            {stage === null ? null : (
                                <span className="text-muted-foreground text-xs">
                                    {stage}
                                </span>
                            )}
                            {item.done ? (
                                <span className="text-muted-foreground text-xs">
                                    {fillMessage(copy.doneBy, {
                                        login: item.done.byLogin,
                                        when: formatDateTime(item.done.at),
                                    })}
                                </span>
                            ) : null}
                        </div>
                        {onToggle ? (
                            <Button
                                aria-describedby={textId}
                                disabled={isPending}
                                onClick={() => onToggle(item)}
                                size="sm"
                                type="button"
                                variant="ghost"
                            >
                                {item.done ? copy.reopen : copy.markDone}
                            </Button>
                        ) : null}
                    </li>
                );
            })}
        </ul>
    );
}
