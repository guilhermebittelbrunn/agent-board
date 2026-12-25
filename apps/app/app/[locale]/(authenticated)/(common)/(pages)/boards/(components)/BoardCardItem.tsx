"use client";

import { Badge } from "@repo/design-system/components/ui/badge";
import { Card } from "@repo/design-system/components/ui/card";
import { cn } from "@repo/design-system/lib/utils";
import {
    type BoardConfig,
    cardTurn,
    displayCardState,
    isDeliveryReverted,
    previewSummary,
} from "@repo/kanban-contract";
import type { CardDTO } from "@repo/sdk/src/types";
import Link from "next/link";
import type { DragEvent, ReactNode } from "react";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { CardCover } from "./CardCover";
import { CardLiveActivity } from "./CardLiveActivity";
import { CardTurnBadge } from "./CardTurnBadge";
import { CycleBadge } from "./CycleBadge";
import type { CardCycleLink } from "./cardCycleMark";
import { PullRequestReviewBadge } from "./PullRequestReviewBadge";
import { StageResultBadge } from "./StageResultBadge";
import { latestStageResult } from "./stageResults";
import { useOpenDetail } from "./useOpenDetail";

type BoardCardItemProps = {
    card: CardDTO;
    config: Pick<BoardConfig, "stages">;
    href: string;
    /** 1-based position, shown only for cards in Tasks. */
    position: number | null;
    draggable: boolean;
    isDragging: boolean;
    /** Just moved here from another column on this screen; plays the entrance once. */
    hasArrived?: boolean;
    boardsDictionary: BoardsDictionary;
    requireChecks: boolean;
    menu: ReactNode;
    /** State, reason and run buttons; replaces the bare state badge when given. */
    runControls?: ReactNode;
    /** The cycle that runs the card or holds it in its queue. */
    cycleLink?: CardCycleLink | null;
    onDragStart: (event: DragEvent<HTMLElement>) => void;
    onDragEnd: () => void;
    onDragOver?: (event: DragEvent<HTMLElement>) => void;
    onDrop?: (event: DragEvent<HTMLElement>) => void;
};

const CHECKS_DOT = {
    pending: "bg-muted-foreground",
    success: "bg-success",
    failure: "bg-destructive",
} as const;

const MAX_CARD_PREVIEWS = 2;

/** Deploy previews of the open pull request: one named "Preview", or the first environments and a count. */
function PreviewLinks({
    card,
    boardsDictionary,
}: {
    card: CardDTO;
    boardsDictionary: BoardsDictionary;
}) {
    const previewCopy = boardsDictionary.board.card.pullRequest.preview;
    const { pullRequest } = card;
    if (
        pullRequest?.state !== "open" ||
        card.lane !== "stage" ||
        pullRequest.previews.length === 0
    ) {
        return null;
    }
    const single = pullRequest.previews.length === 1;
    const shown = pullRequest.previews.slice(0, MAX_CARD_PREVIEWS);
    const hidden = pullRequest.previews.length - shown.length;
    return (
        <>
            {shown.map((preview) => {
                const summary = previewSummary(preview.state);
                const content = (
                    <>
                        <span
                            aria-hidden
                            className={cn(
                                "size-1.5 shrink-0 rounded-full",
                                CHECKS_DOT[summary],
                                summary === "pending" &&
                                    "motion-safe:animate-pulse"
                            )}
                        />
                        <span className="max-w-32 truncate">
                            {single ? previewCopy.label : preview.environment}
                        </span>
                        <span className="sr-only">
                            {previewCopy.state[summary]}
                        </span>
                    </>
                );
                return preview.url === null ? (
                    <span
                        className="flex min-w-0 items-center gap-1.5"
                        key={preview.environment}
                        title={preview.environment}
                    >
                        {content}
                    </span>
                ) : (
                    <a
                        className="flex min-w-0 items-center gap-1.5 hover:text-foreground hover:underline"
                        draggable={false}
                        href={preview.url}
                        key={preview.environment}
                        rel="noopener noreferrer"
                        target="_blank"
                        title={fillMessage(previewCopy.open, {
                            environment: preview.environment,
                        })}
                    >
                        {content}
                    </a>
                );
            })}
            {hidden > 0 ? (
                <span>{fillMessage(previewCopy.more, { count: hidden })}</span>
            ) : null}
        </>
    );
}

/** The pull request in one line: open on the stage with its CI, or closed back in Tasks. */
function PullRequestLine({
    card,
    boardsDictionary,
}: {
    card: CardDTO;
    boardsDictionary: BoardsDictionary;
}) {
    const pullRequestCopy = boardsDictionary.board.card.pullRequest;
    const { pullRequest } = card;
    if (pullRequest === null) {
        return null;
    }
    if (pullRequest.state === "open" && card.lane === "stage") {
        return (
            <span className="relative flex items-center gap-1.5 tabular-nums">
                <span
                    aria-hidden
                    className={cn(
                        "size-1.5 rounded-full",
                        CHECKS_DOT[pullRequest.checksSummary]
                    )}
                />
                {fillMessage(pullRequestCopy.open, {
                    number: pullRequest.number,
                })}
                <span className="sr-only">
                    {pullRequestCopy.checks[pullRequest.checksSummary]}
                </span>
            </span>
        );
    }
    if (pullRequest.state === "closed" && card.lane === "tasks") {
        return (
            <span className="tabular-nums">
                {fillMessage(pullRequestCopy.closed, {
                    number: pullRequest.number,
                })}
            </span>
        );
    }
    return null;
}

/** The state and flags of a card that has no run controls; nothing for a plain card in Done. */
function CardStatusBadges({
    card,
    boardsDictionary,
    requireChecks,
}: {
    card: CardDTO;
    boardsDictionary: BoardsDictionary;
    requireChecks: boolean;
}) {
    const cardCopy = boardsDictionary.board.card;
    const reverted = isDeliveryReverted(card);
    const baseChecksFailed =
        !reverted && Boolean(card.pullRequest?.baseCheckFailure);
    if (
        card.lane === "done" &&
        !card.orphan &&
        !card.doneBySync &&
        !baseChecksFailed &&
        !reverted
    ) {
        return null;
    }
    return (
        <div className="flex flex-wrap items-center gap-1">
            {card.discard?.pending ? (
                <Badge variant="outline">{cardCopy.discarding}</Badge>
            ) : null}
            {card.lane === "done" || card.lane === "discarded" ? null : (
                <CardTurnBadge
                    boardsDictionary={boardsDictionary}
                    card={card}
                    requireChecks={requireChecks}
                />
            )}
            {reverted ? (
                <Badge variant="warning">{cardCopy.reverted}</Badge>
            ) : null}
            {baseChecksFailed ? (
                <Badge variant="destructive">{cardCopy.baseChecksFailed}</Badge>
            ) : null}
            {card.doneBySync ? (
                <Badge variant="outline">{cardCopy.doneBySync}</Badge>
            ) : null}
            {card.orphan ? (
                <Badge variant="outline">{cardCopy.orphan}</Badge>
            ) : null}
        </div>
    );
}

/** Branch and pull request under the card, in one muted line. */
function CardMeta({
    card,
    showBranch,
    boardsDictionary,
}: {
    card: CardDTO;
    showBranch: boolean;
    boardsDictionary: BoardsDictionary;
}) {
    const { pullRequest } = card;
    const hasPullRequestLine =
        pullRequest !== null &&
        ((pullRequest.state === "open" && card.lane === "stage") ||
            (pullRequest.state === "closed" && card.lane === "tasks"));
    const branch = showBranch ? card.branch : null;
    if (!(branch || hasPullRequestLine)) {
        return null;
    }
    return (
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-muted-foreground text-xs">
            <PullRequestLine boardsDictionary={boardsDictionary} card={card} />
            <PullRequestReviewBadge
                boardsDictionary={boardsDictionary}
                card={card}
            />
            <PreviewLinks boardsDictionary={boardsDictionary} card={card} />
            {branch ? (
                <span
                    className="min-w-0 max-w-full truncate font-mono text-[11px]"
                    title={branch}
                    translate="no"
                >
                    {branch}
                </span>
            ) : null}
        </div>
    );
}

/** The newest result a stage reported on the card; nothing for a card without one. */
function CardResult({
    card,
    config,
    boardsDictionary,
}: {
    card: CardDTO;
    config: Pick<BoardConfig, "stages">;
    boardsDictionary: BoardsDictionary;
}) {
    const result = latestStageResult(card);
    return result === null ? null : (
        <div className="flex min-w-0">
            <StageResultBadge
                boardsDictionary={boardsDictionary}
                config={config}
                result={result}
            />
        </div>
    );
}

export function BoardCardItem({
    card,
    config,
    href,
    position,
    draggable,
    isDragging,
    hasArrived = false,
    boardsDictionary,
    requireChecks,
    menu,
    runControls,
    cycleLink,
    onDragStart,
    onDragEnd,
    onDragOver,
    onDrop,
}: BoardCardItemProps) {
    const { onDetailClick } = useOpenDetail();
    const cardCopy = boardsDictionary.board.card;
    const shownState = displayCardState(card);
    const awaitsYou =
        shownState !== "failed" && cardTurn(card, { requireChecks }) === "you";

    return (
        <Card
            className={cn(
                "gap-2 rounded-md p-3 transition-[opacity,scale,border-color] duration-150 ease-(--ease-out)",
                draggable &&
                    "cursor-grab select-none hover:border-foreground/20 active:cursor-grabbing",
                hasArrived &&
                    "motion-safe:fade-in-0 motion-safe:zoom-in-98 motion-safe:animate-in",
                isDragging && "scale-[0.98] opacity-50",
                shownState === "failed" &&
                    "border-destructive/50 shadow-[inset_2px_0_0_var(--color-destructive)] hover:border-destructive/70",
                awaitsYou &&
                    "border-warning/50 shadow-[inset_2px_0_0_var(--color-warning)] hover:border-warning/70"
            )}
            draggable={draggable}
            onDragEnd={onDragEnd}
            onDragOver={onDragOver}
            onDragStart={onDragStart}
            onDrop={onDrop}
        >
            {card.coverImage ? (
                <Link
                    aria-hidden
                    draggable={false}
                    href={href}
                    onClick={onDetailClick(
                        { kind: "card", slug: card.slug },
                        href
                    )}
                    tabIndex={-1}
                >
                    <CardCover
                        alt={fillMessage(cardCopy.cover, { title: card.title })}
                        cover={card.coverImage}
                    />
                </Link>
            ) : null}
            <div className="flex items-start gap-2">
                {position === null ? null : (
                    <span
                        className="min-w-3 pt-px font-mono text-muted-foreground text-xs tabular-nums leading-5"
                        title={fillMessage(cardCopy.position, { position })}
                    >
                        {position}
                    </span>
                )}
                <Link
                    className="line-clamp-3 min-w-0 flex-1 break-words rounded-xs font-medium text-[13px] leading-5 outline-none hover:underline hover:underline-offset-2 focus-visible:ring-2 focus-visible:ring-ring"
                    data-card-link={card.id}
                    draggable={false}
                    href={href}
                    onClick={onDetailClick(
                        { kind: "card", slug: card.slug },
                        href
                    )}
                    title={card.title}
                >
                    {card.title}
                </Link>
                {menu}
            </div>
            <CardResult
                boardsDictionary={boardsDictionary}
                card={card}
                config={config}
            />
            {position === null && !runControls ? (
                <CardStatusBadges
                    boardsDictionary={boardsDictionary}
                    card={card}
                    requireChecks={requireChecks}
                />
            ) : null}
            {position === null ? runControls : null}
            {position === null ? (
                <CardLiveActivity
                    boardsDictionary={boardsDictionary}
                    card={card}
                />
            ) : null}
            {card.lane === "discarded" && card.discard ? (
                <p
                    className="line-clamp-2 break-words text-muted-foreground text-xs"
                    title={card.discard.reason}
                >
                    {fillMessage(cardCopy.discardedReason, {
                        reason: card.discard.reason,
                    })}
                </p>
            ) : null}
            <CycleBadge
                boardsDictionary={boardsDictionary}
                link={cycleLink ?? null}
            />
            <CardMeta
                boardsDictionary={boardsDictionary}
                card={card}
                showBranch={position === null}
            />
        </Card>
    );
}
