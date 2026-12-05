"use client";

import {
    ToggleGroup,
    ToggleGroupItem,
} from "@repo/design-system/components/ui/toggle-group";
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@repo/design-system/components/ui/tooltip";
import { AppWindowIcon, Maximize2Icon, PanelRightIcon } from "lucide-react";
import {
    DETAIL_OPEN_MODES,
    type DetailOpenMode,
    storeDetailOpenMode,
    useDetailOpenMode,
} from "@/shared/lib/detailOpenPreference";
import type { BoardsDictionary } from "./boardConfigIssueMessage";

const ICON_OF = {
    page: Maximize2Icon,
    modal: AppWindowIcon,
    panel: PanelRightIcon,
} as const;

type DetailModeSwitchProps = {
    boardsDictionary: BoardsDictionary;
    onChange?: (mode: DetailOpenMode) => void;
};

export function DetailModeSwitch({
    boardsDictionary,
    onChange,
}: DetailModeSwitchProps) {
    const modeCopy = boardsDictionary.detailMode;
    const mode = useDetailOpenMode();

    return (
        <TooltipProvider>
            <ToggleGroup
                aria-label={modeCopy.label}
                className="h-8 gap-0.5 rounded-md bg-muted p-0.5"
                onValueChange={(next) => {
                    const picked = DETAIL_OPEN_MODES.find(
                        (item) => item === next
                    );
                    if (picked) {
                        storeDetailOpenMode(picked);
                        onChange?.(picked);
                    }
                }}
                spacing={1}
                type="single"
                value={mode}
            >
                {DETAIL_OPEN_MODES.map((item) => {
                    const Icon = ICON_OF[item];
                    return (
                        <Tooltip key={item}>
                            <TooltipTrigger asChild>
                                <ToggleGroupItem
                                    aria-label={modeCopy[item]}
                                    className="h-7 min-w-0 rounded-sm px-2 text-muted-foreground hover:bg-transparent hover:text-foreground data-[state=on]:bg-card data-[state=on]:text-foreground data-[state=on]:shadow-xs dark:data-[state=on]:bg-accent"
                                    value={item}
                                >
                                    <Icon aria-hidden className="size-3.5" />
                                </ToggleGroupItem>
                            </TooltipTrigger>
                            <TooltipContent>{modeCopy[item]}</TooltipContent>
                        </Tooltip>
                    );
                })}
            </ToggleGroup>
        </TooltipProvider>
    );
}
