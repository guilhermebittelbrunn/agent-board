"use client";

import { Kbd } from "@repo/design-system/components/ui/kbd";
import { cn } from "@repo/design-system/lib/utils";
import { SearchIcon } from "lucide-react";
import { useBoardSearchStore } from "../(stores)/boardSearchStore";
import type { BoardsDictionary } from "./boardConfigIssueMessage";

export function BoardSearchTrigger({
    boardsDictionary,
    compact = false,
}: {
    boardsDictionary: BoardsDictionary;
    compact?: boolean;
}) {
    const openSearch = useBoardSearchStore((state) => state.openSearch);
    const isApplePlatform = useBoardSearchStore(
        (state) => state.isApplePlatform
    );
    if (!openSearch) {
        return null;
    }
    const searchCopy = boardsDictionary.search;
    const shortcut = isApplePlatform
        ? searchCopy.shortcutMac
        : searchCopy.shortcutOther;
    return (
        <button
            aria-keyshortcuts={isApplePlatform ? "Meta+K" : "Control+K"}
            aria-label={searchCopy.triggerAria}
            className={cn(
                "flex h-10 w-10 shrink-0 items-center justify-center gap-2 rounded-md border-transparent text-muted-foreground text-sm outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring sm:h-8",
                compact
                    ? "sm:w-8"
                    : "sm:w-full sm:max-w-sm sm:justify-start sm:border sm:border-input sm:bg-background sm:px-2.5 sm:hover:bg-accent"
            )}
            onClick={openSearch}
            type="button"
        >
            <SearchIcon aria-hidden className="size-4 shrink-0" />
            {compact ? null : (
                <>
                    <span className="hidden flex-1 text-left sm:inline">
                        {searchCopy.trigger}
                    </span>
                    <Kbd className="hidden sm:inline-flex">{shortcut}</Kbd>
                </>
            )}
        </button>
    );
}
