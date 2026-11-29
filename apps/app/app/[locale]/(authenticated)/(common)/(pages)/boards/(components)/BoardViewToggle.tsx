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
            onValueChange={(next) => {
                if (next) {
                    onChange(resolveBoardViewMode(next));
                }
            }}
            type="single"
            value={value}
            variant="outline"
        >
            {BOARD_VIEW_MODES.map((mode) => {
                const Icon = ICON_OF[mode];
                return (
                    <ToggleGroupItem key={mode} value={mode}>
                        <Icon aria-hidden className="size-4" />
                        {viewCopy[mode]}
                    </ToggleGroupItem>
                );
            })}
        </ToggleGroup>
    );
}
