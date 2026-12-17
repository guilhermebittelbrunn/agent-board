import { Badge } from "@repo/design-system/components/ui/badge";
import { findPullRequestStage } from "@repo/kanban-contract";
import type { BoardViewDTO, BoardWaitingDTO } from "@repo/sdk/src/types";
import { LockIcon } from "lucide-react";
import Link from "next/link";
import { BoardWaitingCounts } from "./BoardWaitingCounts";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { shortSha } from "./shortSha";

type BoardCardProps = {
    board: BoardViewDTO;
    href: string;
    boardsDictionary: BoardsDictionary;
    waiting?: BoardWaitingDTO;
    waitingLoading?: boolean;
};

export function BoardCard({
    board,
    href,
    boardsDictionary,
    waiting,
    waitingLoading = false,
}: BoardCardProps) {
    const listCopy = boardsDictionary.list;

    return (
        <Link
            className="group flex h-full flex-col gap-4 rounded-lg border bg-card px-4 py-4 text-card-foreground outline-none transition-[border-color,background-color] duration-150 ease-(--ease-out) hover:border-foreground/20 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            href={href}
        >
            <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-1">
                    <h2 className="truncate font-semibold text-[15px] leading-tight tracking-tight">
                        {board.name}
                    </h2>
                    <span
                        className="flex min-w-0 items-center gap-1.5 text-muted-foreground"
                        translate="no"
                    >
                        <span className="truncate font-mono text-xs">
                            {board.repository.fullName}
                        </span>
                        {board.repository.private ? (
                            <LockIcon aria-hidden className="size-3 shrink-0" />
                        ) : null}
                    </span>
                </div>
                <Badge variant="neutral">
                    {boardsDictionary.roles[board.access.role]}
                </Badge>
            </div>
            <BoardWaitingCounts
                boardsDictionary={boardsDictionary}
                loading={waitingLoading}
                pullRequestColumn={
                    findPullRequestStage(board.config)?.column ?? null
                }
                waiting={waiting}
            />
            <p className="mt-auto flex flex-wrap items-center gap-x-1.5 border-t pt-3 text-muted-foreground text-xs tabular-nums">
                <span>
                    {fillMessage(listCopy.stagesCount, {
                        count: board.config.stages.length,
                    })}
                </span>
                <span aria-hidden>·</span>
                <span>
                    {fillMessage(listCopy.readFrom, {
                        ref: board.configSource.ref,
                        sha: shortSha(board.configSource.sha),
                    })}
                </span>
            </p>
        </Link>
    );
}
