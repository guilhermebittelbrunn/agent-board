"use client";

import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@repo/design-system/components/ui/tooltip";
import { getDictionary } from "@repo/internationalization/client";
import { CircleHelpIcon } from "lucide-react";
import type { ReactNode } from "react";

type SettingsHelpProps = {
    summary: string;
    children: ReactNode;
};

/** A short visible sentence; the full explanation opens from the icon button, by hover or keyboard focus. */
export function SettingsHelp({ summary, children }: SettingsHelpProps) {
    const { dictionary } = getDictionary();
    const moreLabel =
        dictionary.apps.app.pages.common.boards.settings.help.more;

    return (
        <div
            className="flex items-center gap-1.5 text-muted-foreground text-sm"
            data-settings-help=""
            role="note"
        >
            <p className="text-pretty">{summary}</p>
            <TooltipProvider>
                <Tooltip>
                    <TooltipTrigger asChild>
                        <button
                            aria-label={moreLabel}
                            className="inline-flex size-6 shrink-0 items-center justify-center rounded-full hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                            type="button"
                        >
                            <CircleHelpIcon aria-hidden className="size-4" />
                        </button>
                    </TooltipTrigger>
                    <TooltipContent className="max-w-xs text-pretty" side="top">
                        {children}
                    </TooltipContent>
                </Tooltip>
            </TooltipProvider>
        </div>
    );
}
