"use client";

import { cn } from "@repo/design-system/lib/utils";
import { getDictionary } from "@repo/internationalization/client";
import {
    ChartColumnIcon,
    type LucideIcon,
    RepeatIcon,
    SquareKanbanIcon,
    TelescopeIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { COMMON_ROUTES } from "@/app/[locale]/(authenticated)/(common)/paths";

export type BoardSection = "board" | "cycles" | "discoveries" | "metrics";

const SECTIONS: BoardSection[] = ["board", "cycles", "discoveries", "metrics"];

const SECTION_ICON: Record<BoardSection, LucideIcon> = {
    board: SquareKanbanIcon,
    cycles: RepeatIcon,
    discoveries: TelescopeIcon,
    metrics: ChartColumnIcon,
};

const SECTION_SEGMENTS: Record<string, BoardSection> = {
    cycles: "cycles",
    discoveries: "discoveries",
    metrics: "metrics",
};

const NON_SECTION_SEGMENTS = new Set([
    "settings",
    "credentials",
    "members",
    "activity",
]);

/**
 * The section of a `/…/boards/<id>/<segment>/…` path; the kanban itself has no segment. A page
 * that is not one of the four sections (the settings) has none active.
 */
export function boardSectionOf(pathname: string): BoardSection | null {
    const segments = pathname.split("/").filter(Boolean);
    const segment = segments[segments.indexOf("boards") + 2] ?? "";
    if (NON_SECTION_SEGMENTS.has(segment)) {
        return null;
    }
    return SECTION_SEGMENTS[segment] ?? "board";
}

type BoardSectionNavProps = {
    boardId: string;
    orientation?: "horizontal" | "vertical";
    onNavigate?: () => void;
};

export function BoardSectionNav({
    boardId,
    orientation = "horizontal",
    onNavigate,
}: BoardSectionNavProps) {
    const { dictionary, locale } = getDictionary();
    const navCopy = dictionary.apps.app.pages.common.boards.nav;
    const boardRoutes = COMMON_ROUTES(dictionary, locale).boards;
    const active = boardSectionOf(usePathname() ?? "");
    const links: Record<BoardSection, string> = {
        board: boardRoutes.detail(boardId).url,
        cycles: boardRoutes.cycles(boardId).url,
        discoveries: boardRoutes.discoveries(boardId).url,
        metrics: boardRoutes.metrics(boardId).url,
    };
    const vertical = orientation === "vertical";

    return (
        <nav aria-label={navCopy.label} className="min-w-0">
            <ul
                className={cn(
                    "flex gap-1",
                    vertical ? "flex-col" : "items-center"
                )}
            >
                {SECTIONS.map((section) => {
                    const isActive = section === active;
                    const Icon = SECTION_ICON[section];
                    return (
                        <li key={section}>
                            <Link
                                aria-current={isActive ? "page" : undefined}
                                className={cn(
                                    "flex items-center whitespace-nowrap rounded-md font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
                                    vertical
                                        ? "size-10 justify-center"
                                        : "h-8 px-2.5 text-[13px]",
                                    isActive && "bg-accent text-foreground"
                                )}
                                href={links[section]}
                                onClick={onNavigate}
                            >
                                {vertical ? (
                                    <>
                                        <Icon aria-hidden className="size-5" />
                                        <span className="sr-only">
                                            {navCopy[section]}
                                        </span>
                                    </>
                                ) : (
                                    navCopy[section]
                                )}
                            </Link>
                        </li>
                    );
                })}
            </ul>
        </nav>
    );
}
