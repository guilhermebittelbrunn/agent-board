"use client";

import { Button } from "@repo/design-system/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@repo/design-system/components/ui/dropdown-menu";
import { cn } from "@repo/design-system/lib/utils";
import { getDictionary } from "@repo/internationalization/client";
import type { BoardViewDTO } from "@repo/sdk/src/types";
import { ChevronDownIcon } from "lucide-react";
import Link from "next/link";
import { COMMON_ROUTES } from "../../../paths";
import { activityLinkFor } from "./activityLinkFor";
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
    boardId: string;
    board?: Pick<BoardViewDTO, "access">;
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

export function BoardSectionNav({
    active,
    boardId,
    board,
    boardsDictionary,
}: BoardSectionNavProps) {
    const navCopy = boardsDictionary.nav;
    const { dictionary, locale } = getDictionary();
    const boardRoutes = COMMON_ROUTES(dictionary, locale).boards;
    const links: Partial<Record<BoardSection, string>> = {
        board: boardRoutes.detail(boardId).url,
        cycles: boardRoutes.cycles(boardId).url,
        discoveries: boardRoutes.discoveries(boardId).url,
        members: boardRoutes.members(boardId).url,
        settings: boardRoutes.settings(boardId).url,
        credentials: boardRoutes.credentials(boardId).url,
        activity: activityLinkFor(board, boardRoutes.activity(boardId).url),
    };
    const sections = SECTIONS.filter((section) => links[section] !== undefined);

    return (
        <nav aria-label={navCopy.label} className="min-w-0">
            <div className="hidden items-center gap-1 md:flex">
                {sections.map((section) => {
                    const isActive = section === active;
                    return (
                        <Link
                            aria-current={isActive ? "page" : undefined}
                            className={cn(
                                "flex h-8 shrink-0 items-center whitespace-nowrap rounded-md px-2.5 font-medium text-[13px] text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
                                isActive && "bg-accent text-foreground"
                            )}
                            href={links[section] ?? ""}
                            key={section}
                        >
                            {navCopy[section]}
                        </Link>
                    );
                })}
            </div>
            <div className="md:hidden">
                <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                        <Button
                            aria-label={navCopy.menuLabel}
                            className="max-w-full"
                            size="sm"
                            variant="ghost"
                        >
                            <span className="truncate">{navCopy[active]}</span>
                            <ChevronDownIcon aria-hidden />
                        </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="center">
                        {sections.map((section) => (
                            <DropdownMenuItem asChild key={section}>
                                <Link
                                    aria-current={
                                        section === active ? "page" : undefined
                                    }
                                    className={cn(
                                        section === active && "font-medium"
                                    )}
                                    href={links[section] ?? ""}
                                >
                                    {navCopy[section]}
                                </Link>
                            </DropdownMenuItem>
                        ))}
                    </DropdownMenuContent>
                </DropdownMenu>
            </div>
        </nav>
    );
}
