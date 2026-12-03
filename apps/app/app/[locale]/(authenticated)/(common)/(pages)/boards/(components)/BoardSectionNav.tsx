"use client";

import { cn } from "@repo/design-system/lib/utils";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { BoardSearchTrigger } from "./BoardSearchTrigger";
import type { BoardsDictionary } from "./boardConfigIssueMessage";

export type BoardSection =
    | "board"
    | "cycles"
    | "discoveries"
    | "members"
    | "settings"
    | "activity"
    | "credentials";

type BoardSectionNavProps = {
    active: BoardSection;
    /** A section without a link is not shown; the activity link goes only to who may read it. */
    links: Record<Exclude<BoardSection, "activity">, string> & {
        activity?: string;
    };
    boardsDictionary: BoardsDictionary;
};

const SECTIONS: BoardSection[] = [
    "board",
    "cycles",
    "discoveries",
    "members",
    "settings",
    "activity",
    "credentials",
];

const EDGE_TOLERANCE_PX = 2;

type Overflow = { start: boolean; end: boolean };

const FADE_MASK: Record<string, string> = {
    none: "",
    start: "[mask-image:linear-gradient(to_right,transparent,black_2.5rem)]",
    end: "[mask-image:linear-gradient(to_left,transparent,black_2.5rem)]",
    both: "[mask-image:linear-gradient(to_right,transparent,black_2.5rem,black_calc(100%-2.5rem),transparent)]",
};

function fadeFor({ start, end }: Overflow): string {
    if (start && end) {
        return FADE_MASK.both;
    }
    if (start) {
        return FADE_MASK.start;
    }
    return end ? FADE_MASK.end : FADE_MASK.none;
}

export function BoardSectionNav({
    active,
    links,
    boardsDictionary,
}: BoardSectionNavProps) {
    const navCopy = boardsDictionary.nav;
    const listRef = useRef<HTMLDivElement>(null);
    const activeRef = useRef<HTMLAnchorElement>(null);
    const [overflow, setOverflow] = useState<Overflow>({
        start: false,
        end: false,
    });

    const measure = useCallback(() => {
        const list = listRef.current;
        if (!list) {
            return;
        }
        const { scrollLeft, scrollWidth, clientWidth } = list;
        setOverflow({
            start: scrollLeft > EDGE_TOLERANCE_PX,
            end: scrollLeft + clientWidth < scrollWidth - EDGE_TOLERANCE_PX,
        });
    }, []);

    useEffect(() => {
        activeRef.current?.scrollIntoView?.({
            block: "nearest",
            inline: "center",
        });
        measure();
        const list = listRef.current;
        if (!list || typeof ResizeObserver === "undefined") {
            return;
        }
        const observer = new ResizeObserver(measure);
        observer.observe(list);
        return () => observer.disconnect();
    }, [measure]);

    return (
        <nav
            aria-label={navCopy.label}
            className="flex items-center gap-2 border-border border-b"
        >
            <div
                className={cn(
                    "-mb-px flex min-w-0 flex-1 gap-1 overflow-x-auto overflow-y-hidden [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
                    fadeFor(overflow)
                )}
                onScroll={measure}
                ref={listRef}
            >
                {SECTIONS.filter((section) => links[section] !== undefined).map(
                    (section) => {
                        const isActive = section === active;
                        return (
                            <Link
                                aria-current={isActive ? "page" : undefined}
                                className={cn(
                                    "relative flex h-10 shrink-0 items-center whitespace-nowrap rounded-t-sm px-3 font-medium text-[13px] text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset sm:h-9 sm:px-2.5",
                                    "after:absolute after:inset-x-2.5 after:bottom-0 after:h-0.5 after:rounded-full after:bg-transparent",
                                    isActive &&
                                        "text-foreground after:bg-signal"
                                )}
                                href={links[section] ?? ""}
                                key={section}
                                ref={isActive ? activeRef : undefined}
                            >
                                {navCopy[section]}
                            </Link>
                        );
                    }
                )}
            </div>
            <BoardSearchTrigger boardsDictionary={boardsDictionary} />
        </nav>
    );
}
