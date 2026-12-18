"use client";

import { Badge } from "@repo/design-system/components/ui/badge";
import {
    Button,
    buttonVariants,
} from "@repo/design-system/components/ui/button";
import { cn } from "@repo/design-system/lib/utils";
import type { RunnerQueueItemDTO } from "@repo/sdk/src/types";
import { ArrowDownIcon, ArrowUpIcon, GripVerticalIcon } from "lucide-react";
import Link from "next/link";
import type { DragEvent } from "react";

export type RunnerQueueRowCopy = {
    name: string;
    stage: string;
    boardBadge: string | null;
    status: string;
    pinned: string | null;
    needsKind: boolean;
    needsKindText: string;
    openLabel: string;
    href: string;
};

type Ordering = {
    position: number;
    isFirst: boolean;
    isLast: boolean;
    disabled: boolean;
    moveUpLabel: string;
    moveDownLabel: string;
    isDragging: boolean;
    onMoveUp: () => void;
    onMoveDown: () => void;
    onDragStart: (event: DragEvent<HTMLLIElement>) => void;
    onDragOver: (event: DragEvent<HTMLLIElement>) => void;
    onDrop: (event: DragEvent<HTMLLIElement>) => void;
    onDragEnd: () => void;
};

type RunnerQueueRowProps = {
    item: RunnerQueueItemDTO;
    copy: RunnerQueueRowCopy;
    /** Absent for a run a column limit still holds: no position, no handle, no buttons. */
    ordering?: Ordering;
};

const STATUS_VARIANT = {
    waiting: "info",
    retry: "warning",
    usage_hold: "warning",
    held_by_wip: "neutral",
} as const;

export function RunnerQueueRow({ item, copy, ordering }: RunnerQueueRowProps) {
    return (
        // biome-ignore lint/a11y/noNoninteractiveElementInteractions: native HTML5 drag; the move buttons are the keyboard path.
        <li
            className={cn(
                "flex flex-col gap-2 rounded-lg border bg-card px-3 py-2.5 sm:flex-row sm:items-center sm:gap-3",
                ordering?.isDragging && "opacity-50"
            )}
            draggable={ordering ? !ordering.disabled : undefined}
            onDragEnd={ordering?.onDragEnd}
            onDragOver={ordering?.onDragOver}
            onDragStart={ordering?.onDragStart}
            onDrop={ordering?.onDrop}
        >
            <div className="flex min-w-0 flex-1 items-center gap-3">
                {ordering ? (
                    <>
                        <GripVerticalIcon
                            aria-hidden
                            className="size-4 shrink-0 cursor-grab text-muted-foreground"
                        />
                        <span className="w-6 shrink-0 text-right font-mono text-muted-foreground text-xs tabular-nums">
                            {ordering.position}
                        </span>
                    </>
                ) : null}
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                        <span className="min-w-0 truncate font-medium text-sm">
                            {copy.name}
                        </span>
                        <span
                            className="font-mono text-muted-foreground text-xs"
                            translate="no"
                        >
                            {copy.stage}
                        </span>
                        {copy.boardBadge ? (
                            <Badge title={copy.boardBadge} variant="outline">
                                <span className="truncate">
                                    {copy.boardBadge}
                                </span>
                            </Badge>
                        ) : null}
                    </div>
                    {copy.pinned || copy.needsKind ? (
                        <p className="text-muted-foreground text-xs">
                            {copy.pinned}
                            {copy.pinned && copy.needsKind ? " · " : null}
                            {copy.needsKind ? copy.needsKindText : null}
                        </p>
                    ) : null}
                </div>
            </div>
            <div
                className={cn(
                    "flex flex-wrap items-center gap-2 sm:shrink-0",
                    ordering && "pl-[3.25rem] sm:pl-0"
                )}
            >
                <Badge variant={STATUS_VARIANT[item.status]}>
                    {copy.status}
                </Badge>
                <Link
                    className={buttonVariants({ size: "sm", variant: "ghost" })}
                    href={copy.href}
                >
                    {copy.openLabel}
                </Link>
                {ordering ? (
                    <div className="flex items-center">
                        <Button
                            aria-label={ordering.moveUpLabel}
                            disabled={ordering.isFirst || ordering.disabled}
                            onClick={ordering.onMoveUp}
                            size="icon"
                            type="button"
                            variant="ghost"
                        >
                            <ArrowUpIcon aria-hidden className="size-4" />
                        </Button>
                        <Button
                            aria-label={ordering.moveDownLabel}
                            disabled={ordering.isLast || ordering.disabled}
                            onClick={ordering.onMoveDown}
                            size="icon"
                            type="button"
                            variant="ghost"
                        >
                            <ArrowDownIcon aria-hidden className="size-4" />
                        </Button>
                    </div>
                ) : null}
            </div>
        </li>
    );
}
