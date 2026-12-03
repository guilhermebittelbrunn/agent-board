"use client";

import { Kbd } from "@repo/design-system/components/ui/kbd";
import { SearchIcon } from "lucide-react";
import { useBoardSearch } from "./BoardSearchProvider";
import type { BoardsDictionary } from "./boardConfigIssueMessage";

export function BoardSearchTrigger({
    boardsDictionary,
}: {
    boardsDictionary: BoardsDictionary;
}) {
    const search = useBoardSearch();
    if (!search) {
        return null;
    }
    const searchCopy = boardsDictionary.search;
    const shortcut = search.isApplePlatform
        ? searchCopy.shortcutMac
        : searchCopy.shortcutOther;
    return (
        <button
            aria-keyshortcuts={search.isApplePlatform ? "Meta+K" : "Control+K"}
            aria-label={searchCopy.triggerAria}
            className="flex h-10 w-10 shrink-0 items-center justify-center gap-2 rounded-md border-transparent text-muted-foreground text-sm outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring sm:h-8 sm:w-44 sm:justify-start sm:border sm:border-input sm:bg-background sm:px-2.5 sm:hover:bg-accent lg:w-56"
            onClick={search.openSearch}
            type="button"
        >
            <SearchIcon aria-hidden className="size-4 shrink-0" />
            <span className="hidden flex-1 text-left sm:inline">
                {searchCopy.trigger}
            </span>
            <Kbd className="hidden sm:inline-flex">{shortcut}</Kbd>
        </button>
    );
}
