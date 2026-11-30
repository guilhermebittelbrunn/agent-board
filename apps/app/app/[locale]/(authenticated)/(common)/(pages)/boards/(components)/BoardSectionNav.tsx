import { cn } from "@repo/design-system/lib/utils";
import Link from "next/link";
import type { BoardsDictionary } from "./boardConfigIssueMessage";

export type BoardSection =
    | "board"
    | "cycles"
    | "discoveries"
    | "members"
    | "settings"
    | "credentials";

type BoardSectionNavProps = {
    active: BoardSection;
    links: Record<BoardSection, string>;
    boardsDictionary: BoardsDictionary;
};

const SECTIONS: BoardSection[] = [
    "board",
    "cycles",
    "discoveries",
    "members",
    "settings",
    "credentials",
];

export function BoardSectionNav({
    active,
    links,
    boardsDictionary,
}: BoardSectionNavProps) {
    const navCopy = boardsDictionary.nav;

    return (
        <nav
            aria-label={navCopy.label}
            className="flex gap-1 overflow-x-auto border-border border-b"
        >
            {SECTIONS.map((section) => (
                <Link
                    aria-current={section === active ? "page" : undefined}
                    className={cn(
                        "relative flex h-9 shrink-0 items-center whitespace-nowrap rounded-t-sm px-2.5 font-medium text-[13px] text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
                        "after:-bottom-px after:absolute after:inset-x-2.5 after:h-0.5 after:rounded-full after:bg-transparent",
                        section === active && "text-foreground after:bg-signal"
                    )}
                    href={links[section]}
                    key={section}
                >
                    {navCopy[section]}
                </Link>
            ))}
        </nav>
    );
}
