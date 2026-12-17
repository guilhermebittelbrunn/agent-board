"use client";

import { Button } from "@repo/design-system/components/ui/button";
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from "@repo/design-system/components/ui/tooltip";
import { RefreshCwIcon } from "lucide-react";
import { useFormatDisplayDateTime } from "@/shared/lib/formatDisplayDateTime";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

type BoardSyncButtonProps = {
    isPending: boolean;
    boardsDictionary: BoardsDictionary;
    /** When the backlog was last read; `null` before the first sync. */
    syncedAt: string | null;
    onSync: () => void;
};

export function BoardSyncButton({
    isPending,
    boardsDictionary,
    syncedAt,
    onSync,
}: BoardSyncButtonProps) {
    const boardCopy = boardsDictionary.board;
    const formatDateTime = useFormatDisplayDateTime();
    const label = isPending ? boardCopy.syncing : boardCopy.sync;

    return (
        <TooltipProvider>
            <Tooltip>
                <TooltipTrigger asChild>
                    <Button
                        aria-label={label}
                        disabled={isPending}
                        onClick={onSync}
                        type="button"
                        variant="outline"
                    >
                        <RefreshCwIcon
                            aria-hidden
                            className={isPending ? "animate-spin" : undefined}
                        />
                        <span className="hidden md:inline">{label}</span>
                    </Button>
                </TooltipTrigger>
                <TooltipContent>
                    {syncedAt
                        ? fillMessage(boardCopy.syncedAt, {
                              date: formatDateTime(syncedAt),
                          })
                        : boardCopy.neverSynced}
                </TooltipContent>
            </Tooltip>
        </TooltipProvider>
    );
}
