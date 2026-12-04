"use client";

import { Button } from "@repo/design-system/components/ui/button";
import type { BoardDispatchPauseDTO } from "@repo/sdk/src/types";
import { PauseIcon } from "lucide-react";
import { useFormatDisplayDateTime } from "@/shared/lib/formatDisplayDateTime";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

type BoardDispatchPauseBannerProps = {
    pause: BoardDispatchPauseDTO;
    canResume: boolean;
    isResuming: boolean;
    boardsDictionary: BoardsDictionary;
    onResume: () => void;
};

/** Stays on top of the board for every member while the board holds its queue. */
export function BoardDispatchPauseBanner({
    pause,
    canResume,
    isResuming,
    boardsDictionary,
    onResume,
}: BoardDispatchPauseBannerProps) {
    const formatDateTime = useFormatDisplayDateTime();
    const pauseCopy = boardsDictionary.board.dispatchPause;
    const date = formatDateTime(pause.pausedAt);
    const [before = "", after = ""] = pauseCopy.banner
        .split("{login}")
        .map((part) => fillMessage(part, { date }));

    return (
        <output
            className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-sm"
            data-dispatch-pause="true"
        >
            <PauseIcon aria-hidden className="size-4 shrink-0 text-warning" />
            <p className="min-w-0 flex-1 text-pretty" suppressHydrationWarning>
                {before}
                <span className="font-medium" translate="no">
                    {pause.pausedBy.login}
                </span>
                {after}
            </p>
            {canResume ? (
                <Button
                    loading={isResuming}
                    onClick={onResume}
                    size="sm"
                    type="button"
                    variant="outline"
                >
                    {pauseCopy.resume}
                </Button>
            ) : null}
        </output>
    );
}
