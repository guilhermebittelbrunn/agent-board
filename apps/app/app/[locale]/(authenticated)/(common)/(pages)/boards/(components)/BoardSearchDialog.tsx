"use client";

import {
    Command,
    CommandGroup,
    CommandInput,
    CommandItem,
    CommandList,
} from "@repo/design-system/components/ui/command";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@repo/design-system/components/ui/dialog";
import { cn } from "@repo/design-system/lib/utils";
import { getDictionary } from "@repo/internationalization/client";
import { resolveColumnColors } from "@repo/kanban-contract";
import { CompassIcon, FileTextIcon, RepeatIcon } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import {
    type ComponentType,
    useDeferredValue,
    useMemo,
    useRef,
    useState,
} from "react";
import { useFormatDisplayDateTime } from "@/shared/lib/formatDisplayDateTime";
import { COMMON_ROUTES } from "../../../paths";
import { useFindBoardById } from "../(hooks)/useFindBoardById";
import { useListBoardCards } from "../(hooks)/useListBoardCards";
import { useListBoardCycles } from "../(hooks)/useListBoardCycles";
import { useListBoardDiscoveries } from "../(hooks)/useListBoardDiscoveries";
import { useBoardSearchStore } from "../(stores)/boardSearchStore";
import { fillMessage } from "./boardConfigIssueMessage";
import {
    type BoardSearchItem,
    type BoardSearchKind,
    cardSearchItems,
    cycleSearchItems,
    discoverySearchItems,
    filterSearchItems,
} from "./boardSearchItems";
import { columnColorClass } from "./columnColor";
import { detailTargetOf } from "./detailOverlayContext";
import { useOpenDetail } from "./useOpenDetail";

type BoardSearchDialogProps = {
    boardId: string;
};

const KIND_ICON: Record<
    BoardSearchKind,
    ComponentType<{ className?: string }>
> = {
    card: FileTextIcon,
    discovery: CompassIcon,
    cycle: RepeatIcon,
};

export function BoardSearchDialog({ boardId }: BoardSearchDialogProps) {
    const open = useBoardSearchStore((state) => state.open) ?? false;
    const setOpen = useBoardSearchStore((state) => state.setOpen);
    const { dictionary } = getDictionary();
    const searchCopy = dictionary.apps.app.pages.common.boards.search;
    const previouslyFocused = useRef<HTMLElement | null>(null);
    return (
        <Dialog onOpenChange={setOpen ?? undefined} open={open}>
            <DialogContent
                className="overflow-hidden p-0"
                onCloseAutoFocus={(event) => {
                    // The dialog is controlled and has no DialogTrigger, so Radix has nowhere to return focus to.
                    const target = previouslyFocused.current;
                    previouslyFocused.current = null;
                    if (target?.isConnected) {
                        event.preventDefault();
                        target.focus();
                    }
                }}
                onOpenAutoFocus={() => {
                    previouslyFocused.current =
                        document.activeElement instanceof HTMLElement
                            ? document.activeElement
                            : null;
                }}
                showCloseButton={false}
            >
                <DialogHeader className="sr-only">
                    <DialogTitle>{searchCopy.dialogTitle}</DialogTitle>
                    <DialogDescription>
                        {searchCopy.dialogDescription}
                    </DialogDescription>
                </DialogHeader>
                <BoardSearchResults
                    boardId={boardId}
                    onClose={() => setOpen?.(false)}
                />
            </DialogContent>
        </Dialog>
    );
}

// Radix unmounts closed dialog content, so the list queries only observe while the search is open.
function BoardSearchResults({
    boardId,
    onClose,
}: {
    boardId: string;
    onClose: () => void;
}) {
    const [query, setQuery] = useState("");
    const deferredQuery = useDeferredValue(query);
    const router = useRouter();
    const { openDetail } = useOpenDetail();
    const pathname = usePathname();
    const formatDateTime = useFormatDisplayDateTime();
    const { dictionary, locale } = getDictionary();
    const boardsDictionary = dictionary.apps.app.pages.common.boards;
    const searchCopy = boardsDictionary.search;
    const { data: board } = useFindBoardById(boardId);
    const cards = useListBoardCards(boardId);
    const discoveries = useListBoardDiscoveries(boardId);
    const cycles = useListBoardCycles(boardId);

    const columnColors = useMemo(
        () =>
            board ? resolveColumnColors(board.config, board.columnColors) : {},
        [board]
    );

    const allGroups = useMemo(() => {
        const routes = COMMON_ROUTES(dictionary, locale);
        const context = {
            boardsDictionary,
            config: board?.config ?? null,
            columnColors,
            formatDateTime,
            href: (kind: BoardSearchKind, key: string) => {
                if (kind === "card") {
                    return routes.boards.card(boardId, key).url;
                }
                if (kind === "discovery") {
                    return routes.boards.discovery(boardId, key).url;
                }
                return routes.boards.cycle(boardId, key).url;
            },
        };
        return [
            {
                key: "cards",
                heading: searchCopy.groups.cards,
                all: cardSearchItems(cards.data, context),
            },
            {
                key: "discoveries",
                heading: searchCopy.groups.discoveries,
                all: discoverySearchItems(discoveries.data, context),
            },
            {
                key: "cycles",
                heading: searchCopy.groups.cycles,
                all: cycleSearchItems(cycles.data, context),
            },
        ];
    }, [
        board?.config,
        boardId,
        boardsDictionary,
        cards.data,
        columnColors,
        cycles.data,
        dictionary,
        discoveries.data,
        formatDateTime,
        locale,
        searchCopy.groups,
    ]);

    const groups = useMemo(
        () =>
            allGroups.map((group) => ({
                ...group,
                items: filterSearchItems(group.all, deferredQuery),
            })),
        [allGroups, deferredQuery]
    );

    const hasMatches = groups.some((group) => group.items.length > 0);
    const hasItems = groups.some((group) => group.all.length > 0);
    const isLoading =
        cards.isLoading || discoveries.isLoading || cycles.isLoading;
    const hasError = Boolean(cards.error || discoveries.error || cycles.error);

    const select = (item: BoardSearchItem) => {
        onClose();
        if (item.href === pathname) {
            return;
        }
        const key = item.value.slice(item.value.indexOf(":") + 1);
        if (!openDetail(detailTargetOf(item.kind, key), item.href)) {
            router.push(item.href);
        }
    };

    let status: string | null = null;
    if (!hasMatches) {
        if (isLoading) {
            status = searchCopy.loading;
        } else if (hasItems) {
            status = fillMessage(searchCopy.empty, {
                query: deferredQuery.trim(),
            });
        } else if (!hasError) {
            status = searchCopy.emptyBoard;
        }
    }

    return (
        <Command
            className="**:data-[slot=command-input-wrapper]:h-12 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-muted-foreground [&_[cmdk-group]]:px-2 [&_[cmdk-input]]:h-12 [&_[cmdk-item]]:px-2 [&_[cmdk-item]]:py-2.5"
            label={searchCopy.dialogTitle}
            shouldFilter={false}
        >
            <CommandInput
                autoComplete="off"
                onValueChange={setQuery}
                placeholder={searchCopy.placeholder}
                spellCheck={false}
                value={query}
            />
            {status ? (
                <output className="block py-6 text-center text-muted-foreground text-sm">
                    {status}
                </output>
            ) : null}
            <CommandList
                className="max-h-[min(60dvh,420px)]"
                label={searchCopy.resultsLabel}
            >
                {groups.map((group) =>
                    group.items.length > 0 ? (
                        <CommandGroup heading={group.heading} key={group.key}>
                            {group.items.map((item) => {
                                const Icon = KIND_ICON[item.kind];
                                return (
                                    <CommandItem
                                        key={item.value}
                                        onSelect={() => select(item)}
                                        value={item.value}
                                    >
                                        <Icon aria-hidden className="size-4" />
                                        <span className="flex min-w-0 flex-1 flex-col">
                                            <span className="truncate">
                                                {item.title}
                                            </span>
                                            {item.subtitle ? (
                                                <span
                                                    className={cn(
                                                        "truncate text-muted-foreground text-xs",
                                                        item.subtitleColor &&
                                                            "w-fit max-w-full rounded-sm px-1.5 py-0.5 font-medium",
                                                        columnColorClass(
                                                            item.subtitleColor
                                                        )
                                                    )}
                                                >
                                                    {item.subtitle}
                                                </span>
                                            ) : null}
                                        </span>
                                        {item.meta ? (
                                            <span className="hidden shrink-0 text-muted-foreground text-xs sm:inline">
                                                {item.meta}
                                            </span>
                                        ) : null}
                                    </CommandItem>
                                );
                            })}
                        </CommandGroup>
                    ) : null
                )}
            </CommandList>
            {hasError ? (
                <output className="block px-3 py-3 text-muted-foreground text-xs">
                    {searchCopy.partialError}
                </output>
            ) : null}
        </Command>
    );
}
