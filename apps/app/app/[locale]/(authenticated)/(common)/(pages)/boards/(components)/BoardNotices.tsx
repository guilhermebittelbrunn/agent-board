"use client";

import { Badge } from "@repo/design-system/components/ui/badge";
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
} from "@repo/design-system/components/ui/sheet";
import type { BoardViewDTO } from "@repo/sdk/src/types";
import { ChevronRightIcon, TriangleAlertIcon } from "lucide-react";
import Link from "next/link";
import { Fragment, type ReactNode, useState } from "react";
import { useFindBoardBacklogAudit } from "../(hooks)/useFindBoardBacklogAudit";
import {
    BacklogAuditNotice,
    backlogAuditTitle,
    isBacklogAuditNoticeShown,
} from "./BacklogAuditNotice";
import { BoardDispatchPauseBanner } from "./BoardDispatchPauseBanner";
import { BoardSyncSkipped } from "./BoardSyncSkipped";
import { backlogAuditStatusText } from "./backlogAuditStatusText";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

type BoardNoticesProps = {
    board: BoardViewDTO;
    boardsDictionary: BoardsDictionary;
    /** On the kanban the notices share one line on phones, so the columns keep their height. */
    compact: boolean;
    canPause: boolean;
    canPrioritize: boolean;
    canTrigger: boolean;
    isResuming: boolean;
    onResume: () => void;
    cardHref: (slug: string) => string;
    credentialsHref: string;
};

type Notice = { key: string; summary: string; content: ReactNode };

function useBoardNotices({
    board,
    boardsDictionary,
    canPause,
    canPrioritize,
    canTrigger,
    isResuming,
    onResume,
    cardHref,
    credentialsHref,
}: Omit<BoardNoticesProps, "compact">): Notice[] {
    const boardCopy = boardsDictionary.board;
    const { data: audit } = useFindBoardBacklogAudit(board.id, canPrioritize);
    const notices: Notice[] = [];

    if (board.dispatchPause) {
        notices.push({
            key: "pause",
            summary: boardCopy.dispatchPause.paused,
            content: (
                <BoardDispatchPauseBanner
                    boardsDictionary={boardsDictionary}
                    canResume={canPause}
                    isResuming={isResuming}
                    onResume={onResume}
                    pause={board.dispatchPause}
                />
            ),
        });
    }
    if (canTrigger && board.executor === null) {
        notices.push({
            key: "executor",
            summary: boardCopy.noExecutor,
            content: (
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-sm">
                    <TriangleAlertIcon
                        aria-hidden
                        className="size-4 shrink-0 text-warning"
                    />
                    <span className="min-w-0 text-pretty">
                        {boardCopy.noExecutor}
                    </span>
                    <Link
                        className="rounded-xs font-medium text-signal underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                        href={credentialsHref}
                    >
                        {boardCopy.noExecutorLink}
                    </Link>
                </p>
            ),
        });
    }
    if (board.backlogSync && board.backlogSync.skippedTotal > 0) {
        notices.push({
            key: "skipped",
            summary: boardCopy.skipped.title,
            content: (
                <BoardSyncSkipped
                    backlogSync={board.backlogSync}
                    boardsDictionary={boardsDictionary}
                />
            ),
        });
    }
    const suspectTotal = board.backlogSync?.suspectTotal ?? 0;
    if (canPrioritize && isBacklogAuditNoticeShown(suspectTotal, audit)) {
        notices.push({
            key: "audit",
            summary:
                suspectTotal === 0 && audit
                    ? backlogAuditStatusText(audit, boardsDictionary)
                    : backlogAuditTitle(suspectTotal, boardsDictionary),
            content: (
                <BacklogAuditNotice
                    board={board}
                    boardsDictionary={boardsDictionary}
                    canTrigger={canTrigger}
                    cardHref={cardHref}
                    credentialsHref={credentialsHref}
                />
            ),
        });
    }
    return notices;
}

export function BoardNotices({ compact, ...props }: BoardNoticesProps) {
    const notices = useBoardNotices(props);
    const [isOpen, setIsOpen] = useState(false);
    const noticesCopy = props.boardsDictionary.board.notices;
    const [first] = notices;

    if (!first) {
        // The sheet leaves with the last notice and must not come back open with the next one.
        if (isOpen) {
            setIsOpen(false);
        }
        return null;
    }

    const contents = notices.map(({ key, content }) => (
        <Fragment key={key}>{content}</Fragment>
    ));
    if (!compact) {
        return contents;
    }
    const openLabel =
        notices.length === 1
            ? noticesCopy.open
            : fillMessage(noticesCopy.openMany, { count: notices.length });

    return (
        <>
            <div className="hidden md:contents">{contents}</div>
            <output className="block md:hidden">
                <button
                    className="relative flex h-10 w-full items-center gap-2 rounded-md border border-warning/30 bg-warning/10 px-3 text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset active:bg-warning/20"
                    onClick={() => setIsOpen(true)}
                    type="button"
                >
                    <TriangleAlertIcon
                        aria-hidden
                        className="size-4 shrink-0 text-warning"
                    />
                    <span className="min-w-0 flex-1 truncate">
                        {first.summary}
                    </span>
                    {notices.length > 1 ? (
                        <Badge aria-hidden variant="secondary">
                            +{notices.length - 1}
                        </Badge>
                    ) : null}
                    <span className="sr-only">{openLabel}</span>
                    <ChevronRightIcon
                        aria-hidden
                        className="size-4 shrink-0 text-muted-foreground"
                    />
                </button>
            </output>
            <Sheet onOpenChange={setIsOpen} open={isOpen}>
                <SheetContent className="max-h-[80dvh] gap-0" side="bottom">
                    <SheetHeader>
                        <SheetTitle>{noticesCopy.title}</SheetTitle>
                        <SheetDescription className="sr-only">
                            {openLabel}
                        </SheetDescription>
                    </SheetHeader>
                    <div className="relative flex min-h-0 flex-col gap-3 overflow-y-auto overscroll-contain px-4 pb-4">
                        {contents}
                    </div>
                </SheetContent>
            </Sheet>
        </>
    );
}
