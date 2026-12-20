"use client";

import {
    ToggleGroup,
    ToggleGroupItem,
} from "@repo/design-system/components/ui/toggle-group";
import { KanbanIcon, ListIcon } from "lucide-react";
import {
    BOARD_VIEW_MODES,
    type BoardViewMode,
    resolveBoardViewMode,
} from "@/shared/lib/boardViewMode";
import type { BoardsDictionary } from "./boardConfigIssueMessage";

type BoardViewToggleProps = {
    value: BoardViewMode;
    boardsDictionary: BoardsDictionary;
    onChange: (mode: BoardViewMode) => void;
};

const ICON_OF = { kanban: KanbanIcon, list: ListIcon } as const;

export function BoardViewToggle({
    value,
    boardsDictionary,
    onChange,
}: BoardViewToggleProps) {
    const viewCopy = boardsDictionary.board.view;

    return (
        <ToggleGroup
            aria-label={viewCopy.label}
            className="h-8 gap-0.5 rounded-md bg-muted p-0.5 max-md:h-11"
            onValueChange={(next) => {
                if (next) {
                    onChange(resolveBoardViewMode(next));
                }
            }}
            spacing={1}
            type="single"
            value={value}
        >
            {BOARD_VIEW_MODES.map((mode) => {
                const Icon = ICON_OF[mode];
                return (
                    <ToggleGroupItem
                        aria-label={viewCopy[mode]}
                        className="h-7 min-w-0 gap-1.5 rounded-sm px-2.5 text-[13px] text-muted-foreground hover:bg-transparent hover:text-foreground data-[state=on]:bg-card data-[state=on]:text-foreground data-[state=on]:shadow-xs max-md:h-10 max-md:min-w-10 max-md:px-3 dark:data-[state=on]:bg-accent"
                        key={mode}
                        value={mode}
                    >
                        <Icon aria-hidden className="size-3.5" />
                        <span className="hidden md:inline">
                            {viewCopy[mode]}
                        </span>
                    </ToggleGroupItem>
                );
            })}
        </ToggleGroup>
    );
}
