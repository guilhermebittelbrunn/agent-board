"use client";

import { cn } from "@repo/design-system/lib/utils";
import { getDictionary } from "@repo/internationalization/client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { COMMON_ROUTES } from "@/app/[locale]/(authenticated)/(common)/paths";

export type BoardSection =
    | "board"
    | "cycles"
    | "discoveries"
    | "metrics"
    | "settings"
    | "credentials";

const SECTIONS: BoardSection[] = [
    "board",
    "cycles",
    "discoveries",
    "metrics",
    "settings",
    "credentials",
];

const SECTION_SEGMENTS: Record<string, BoardSection> = {
    cycles: "cycles",
    discoveries: "discoveries",
    metrics: "metrics",
    settings: "settings",
    credentials: "credentials",
};

/** The section of a `/…/boards/<id>/<segment>/…` path; the kanban itself has no segment. */
export function boardSectionOf(pathname: string): BoardSection {
    const segments = pathname.split("/").filter(Boolean);
    const afterBoards = segments.indexOf("boards") + 2;
    return SECTION_SEGMENTS[segments[afterBoards] ?? ""] ?? "board";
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
        settings: boardRoutes.settings(boardId).url,
        credentials: boardRoutes.credentials(boardId).url,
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
                    return (
                        <li key={section}>
                            <Link
                                aria-current={isActive ? "page" : undefined}
                                className={cn(
                                    "flex items-center whitespace-nowrap rounded-md font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
                                    vertical
                                        ? "h-10 px-3 text-sm"
                                        : "h-8 px-2.5 text-[13px]",
                                    isActive && "bg-accent text-foreground"
                                )}
                                href={links[section]}
                                onClick={onNavigate}
                            >
                                {navCopy[section]}
                            </Link>
                        </li>
                    );
                })}
            </ul>
        </nav>
    );
}
