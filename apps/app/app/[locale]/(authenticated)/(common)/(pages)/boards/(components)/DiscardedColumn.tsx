"use client";

import { Badge } from "@repo/design-system/components/ui/badge";
import { Button } from "@repo/design-system/components/ui/button";
import { ChevronsRightIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { BoardColumn, type BoardColumnProps } from "./BoardColumn";
import { boardColumnTitle } from "./boardColumnTitle";
import { fillMessage } from "./boardConfigIssueMessage";

/**
 * Discarded cards sit in a narrow strip with their count until someone opens it; the state
 * lives on the screen only, so a reload folds it again.
 */
export function DiscardedColumn(props: BoardColumnProps) {
    const { column, count, boardsDictionary } = props;
    const columnsCopy = boardsDictionary.board.columns;
    const [isOpen, setIsOpen] = useState(false);
    const hasToggled = useRef(false);
    const expandRef = useRef<HTMLButtonElement>(null);
    const collapseRef = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        if (hasToggled.current) {
            (isOpen ? collapseRef : expandRef).current?.focus();
        }
    }, [isOpen]);

    const toggle = (open: boolean) => {
        hasToggled.current = true;
        setIsOpen(open);
    };

    if (isOpen) {
        return (
            <BoardColumn
                {...props}
                headerAction={
                    <Button
                        aria-expanded
                        aria-label={columnsCopy.discardedCollapse}
                        className="-mr-0.5 opacity-75 hover:bg-foreground/10 hover:opacity-100"
                        onClick={() => toggle(false)}
                        ref={collapseRef}
                        size="icon-xs"
                        type="button"
                        variant="ghost"
                    >
                        <ChevronsRightIcon aria-hidden />
                    </Button>
                }
            />
        );
    }

    return (
        <section className="flex w-11 shrink-0 snap-start flex-col rounded-lg bg-muted/50 md:h-full dark:bg-muted/30">
            <button
                aria-expanded={false}
                aria-label={fillMessage(columnsCopy.discardedExpand, {
                    count,
                })}
                className="flex min-h-40 flex-1 flex-col items-center gap-3 rounded-lg px-1 py-3 outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                onClick={() => toggle(true)}
                ref={expandRef}
                type="button"
            >
                <Badge variant="outline">{count}</Badge>
                <span className="font-semibold text-[13px] [writing-mode:vertical-rl]">
                    {boardColumnTitle(column, boardsDictionary)}
                </span>
            </button>
        </section>
    );
}
