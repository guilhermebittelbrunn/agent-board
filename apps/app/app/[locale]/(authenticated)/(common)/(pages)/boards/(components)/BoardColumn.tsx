"use client";

import { Button } from "@repo/design-system/components/ui/button";
import { cn } from "@repo/design-system/lib/utils";
import type { ColumnColor } from "@repo/kanban-contract";
import { LockIcon, PlusIcon } from "lucide-react";
import { type DragEvent, type ReactNode, useId } from "react";
import { useBoardDragStore } from "../(stores)/boardDragStore";
import { boardColumnTitle } from "./boardColumnTitle";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { columnColorClass } from "./columnColor";
import {
    type BoardScreenColumn,
    isNotReadyColumn,
    isRemovedStage,
} from "./groupCardsByColumn";

const COLUMN_HEIGHT = "md:h-full md:max-h-full";

function columnBodyTag(column: BoardScreenColumn): "div" | "ol" | "ul" {
    if (isNotReadyColumn(column)) {
        return "div";
    }
    return column.lane === "tasks" ? "ol" : "ul";
}

export type BoardColumnProps = {
    column: BoardScreenColumn;
    count: number;
    color: ColumnColor | null;
    emptyHint: string;
    boardsDictionary: BoardsDictionary;
    children: ReactNode;
    /** Shown on the Drafts column to whoever can start a spec draft. */
    onAdd?: () => void;
    /** A control at the end of the header, such as the button that folds the column. */
    headerAction?: ReactNode;
    onDragOver: (event: DragEvent<HTMLElement>) => void;
    onDragLeave: () => void;
    onDrop: (event: DragEvent<HTMLElement>) => void;
};

function ColumnSubtitle({
    column,
    boardsDictionary,
    blockedBy,
}: {
    column: BoardScreenColumn;
    boardsDictionary: BoardsDictionary;
    blockedBy: string | null;
}) {
    const columnsCopy = boardsDictionary.board.columns;
    if (blockedBy !== null) {
        const reason = fillMessage(columnsCopy.outOfOrder, {
            column: blockedBy,
        });
        return (
            <span className="flex min-w-0 items-center gap-1 text-muted-foreground text-xs leading-snug">
                <LockIcon aria-hidden className="size-3 shrink-0" />
                <span className="truncate" title={reason}>
                    {reason}
                </span>
            </span>
        );
    }
    if (isRemovedStage(column)) {
        return (
            <span
                className="truncate font-mono text-[11px] opacity-75"
                title={column.stageKey}
                translate="no"
            >
                {column.stageKey}
            </span>
        );
    }
    if (column.lane === "stage") {
        const effort =
            boardsDictionary.effort[
                column.effort as keyof BoardsDictionary["effort"]
            ] ?? column.effort;
        const config = `${column.command} · ${column.model} · ${effort}`;
        return (
            <span
                className="truncate font-mono text-[11px] opacity-75"
                title={config}
                translate="no"
            >
                {config}
            </span>
        );
    }
    const hintOf = {
        drafts: columnsCopy.draftsHint,
        tasks: columnsCopy.tasksHint,
        done: columnsCopy.doneHint,
        discarded: columnsCopy.discardedHint,
        notReady: columnsCopy.notReadyHint,
    } as const;
    return (
        <span className="text-xs leading-snug opacity-75">
            {hintOf[column.lane]}
        </span>
    );
}

export function BoardColumn({
    column,
    count,
    color,
    emptyHint,
    boardsDictionary,
    children,
    onAdd,
    headerAction,
    onDragOver,
    onDragLeave,
    onDrop,
}: BoardColumnProps) {
    const titleId = useId();
    const isDropTarget = useBoardDragStore(
        (state) => state.dropColumnId === column.id
    );
    const blockedBy = useBoardDragStore(
        (state) => state.blockedColumns[column.id] ?? null
    );
    const title = boardColumnTitle(column, boardsDictionary);
    const BodyTag = columnBodyTag(column);

    return (
        // biome-ignore lint/a11y/noNoninteractiveElementInteractions: the column is only a drop zone for mouse dragging; the card menu moves cards by keyboard
        <section
            aria-labelledby={titleId}
            className={cn(
                "flex w-[min(20rem,calc(100vw-3rem))] shrink-0 snap-start flex-col gap-2 rounded-lg bg-muted/50 p-1.5 transition-[background-color,outline-color] duration-150 ease-(--ease-out) md:w-auto md:min-w-72 md:max-w-96 md:flex-1 dark:bg-muted/30",
                COLUMN_HEIGHT,
                isDropTarget &&
                    "-outline-offset-2 bg-signal/5 outline-dashed outline-2 outline-signal dark:bg-signal/10"
            )}
            data-drop-blocked={blockedBy === null ? undefined : ""}
            data-drop-target={isDropTarget ? "" : undefined}
            onDragLeave={onDragLeave}
            onDragOver={onDragOver}
            onDrop={onDrop}
        >
            <header
                className={cn(
                    "flex min-h-11 shrink-0 items-start gap-2 rounded-md px-2 py-1.5",
                    columnColorClass(color)
                )}
            >
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <h2
                        className="flex items-baseline gap-1.5 font-semibold text-[13px] leading-5"
                        id={titleId}
                    >
                        <span className="truncate" title={title}>
                            {title}
                        </span>
                        <span
                            aria-hidden
                            className="font-normal text-xs tabular-nums opacity-85"
                        >
                            {count}
                        </span>
                        <span className="sr-only">
                            {count === 1
                                ? boardsDictionary.board.columns.countOne
                                : fillMessage(
                                      boardsDictionary.board.columns.countOther,
                                      { count }
                                  )}
                        </span>
                    </h2>
                    <ColumnSubtitle
                        blockedBy={blockedBy}
                        boardsDictionary={boardsDictionary}
                        column={column}
                    />
                </div>
                {onAdd ? (
                    <Button
                        aria-label={boardsDictionary.board.columns.addDraft}
                        className="-mr-0.5 opacity-75 hover:bg-foreground/10 hover:opacity-100"
                        onClick={onAdd}
                        size="icon-xs"
                        type="button"
                        variant="ghost"
                    >
                        <PlusIcon aria-hidden />
                    </Button>
                ) : null}
                {headerAction}
            </header>
            {count === 0 ? (
                <div
                    className={cn(
                        "flex min-h-24 items-center justify-center text-balance rounded-md border border-border border-dashed px-3 py-6 text-center text-muted-foreground text-xs leading-relaxed transition-opacity duration-150 ease-(--ease-out)",
                        blockedBy !== null && "opacity-40"
                    )}
                >
                    {emptyHint}
                </div>
            ) : (
                <BodyTag
                    className={cn(
                        "flex flex-col gap-1.5 transition-opacity duration-150 ease-(--ease-out) md:min-h-0 md:flex-1 md:overflow-y-auto md:p-0.5",
                        blockedBy !== null && "opacity-40"
                    )}
                >
                    {children}
                </BodyTag>
            )}
        </section>
    );
}
