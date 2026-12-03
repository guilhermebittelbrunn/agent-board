"use client";

import { Badge } from "@repo/design-system/components/ui/badge";
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from "@repo/design-system/components/ui/collapsible";
import { draftStatus } from "@repo/kanban-contract";
import type { CardDTO } from "@repo/sdk/src/types";
import { ChevronDownIcon } from "lucide-react";
import Link from "next/link";
import { useId } from "react";
import { boardColumnTitle } from "./boardColumnTitle";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { CardCoverThumbnail } from "./CardCoverThumbnail";
import { CardMoveMenu, type MoveDestination } from "./CardMoveMenu";
import { CardTurnBadge } from "./CardTurnBadge";
import { CycleBadge } from "./CycleBadge";
import type { CardCycleLink } from "./cardCycleMark";
import { draftStatusBadge } from "./draftCardStatus";
import { emptyHintOf } from "./emptyHintOf";
import {
    type BoardScreenColumn,
    type GroupedColumn,
    isNotReadyColumn,
    reorderedSlugs,
} from "./groupCardsByColumn";
import { type NotReadyActions, NotReadyCards } from "./NotReadyCards";
import { SpecStatusBadge } from "./SpecStatusBadge";
import { TurnActorIcon } from "./TurnActorIcon";
import { draftTurnActor } from "./turnActor";
import { useMovedCardMenuFocus } from "./useMovedCardMenuFocus";

type BoardListViewProps = {
    columns: GroupedColumn[];
    canPrioritize: boolean;
    canTrigger: boolean;
    boardsDictionary: BoardsDictionary;
    cardHref: (slug: string) => string;
    onMove: (card: CardDTO, destination: MoveDestination) => void;
    onReorder: (card: CardDTO, slugs: string[], index: number) => void;
    cycleLinkOf?: (card: CardDTO) => CardCycleLink | null;
    notReady: NotReadyActions;
};

type ListCardRowProps = {
    card: CardDTO;
    index: number;
    grouped: GroupedColumn;
    screenColumns: BoardScreenColumn[];
    canPrioritize: boolean;
    canTrigger: boolean;
    boardsDictionary: BoardsDictionary;
    href: string;
    cycleLink: CardCycleLink | null;
    onMove: (destination: MoveDestination) => void;
    onReorder: (index: number) => void;
};

function RowBadges({
    card,
    cycleLink,
    boardsDictionary,
}: {
    card: CardDTO;
    cycleLink: CardCycleLink | null;
    boardsDictionary: BoardsDictionary;
}) {
    const cardCopy = boardsDictionary.board.card;
    if (card.lane === "drafts") {
        const status = draftStatus(card);
        const badge = draftStatusBadge(status, boardsDictionary);
        return (
            <Badge
                dot={status !== "idle"}
                pulse={status === "writing"}
                variant={badge.variant}
            >
                <TurnActorIcon actor={draftTurnActor(status)} />
                {badge.label}
            </Badge>
        );
    }
    return (
        <>
            <SpecStatusBadge
                boardsDictionary={boardsDictionary}
                status={card.spec.status}
            />
            {card.doneBySync ? (
                <Badge variant="outline">{cardCopy.doneBySync}</Badge>
            ) : null}
            {card.lane === "done" ? null : (
                <CardTurnBadge
                    boardsDictionary={boardsDictionary}
                    card={card}
                />
            )}
            <CycleBadge boardsDictionary={boardsDictionary} link={cycleLink} />
            {card.orphan ? (
                <Badge variant="outline">{cardCopy.orphan}</Badge>
            ) : null}
        </>
    );
}

function ListCardRow({
    card,
    index,
    grouped,
    screenColumns,
    canPrioritize,
    canTrigger,
    boardsDictionary,
    href,
    cycleLink,
    onMove,
    onReorder,
}: ListCardRowProps) {
    const isTasks = grouped.column.lane === "tasks";
    const canMove =
        canPrioritize && card.activeRunId === null && card.lane !== "drafts";

    return (
        <li className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
            <div className="flex min-w-0 flex-1 basis-48 items-baseline gap-2">
                {isTasks ? (
                    <span
                        className="min-w-3 font-mono text-muted-foreground text-xs tabular-nums"
                        title={fillMessage(
                            boardsDictionary.board.card.position,
                            { position: index + 1 }
                        )}
                    >
                        {index + 1}
                    </span>
                ) : null}
                {card.coverImage ? (
                    <CardCoverThumbnail
                        alt={fillMessage(boardsDictionary.board.card.cover, {
                            title: card.title,
                        })}
                        cover={card.coverImage}
                    />
                ) : null}
                <Link
                    className="min-w-0 break-words rounded-xs font-medium text-[13px] leading-5 outline-none hover:underline hover:underline-offset-2 focus-visible:ring-2 focus-visible:ring-ring"
                    data-card-link={card.id}
                    href={href}
                >
                    {card.title}
                </Link>
            </div>
            <div className="flex flex-wrap items-center gap-1">
                <RowBadges
                    boardsDictionary={boardsDictionary}
                    card={card}
                    cycleLink={cycleLink}
                />
            </div>
            {canMove ? (
                <span className="contents" data-card-menu={card.id}>
                    <CardMoveMenu
                        boardsDictionary={boardsDictionary}
                        canTrigger={canTrigger}
                        card={card}
                        columns={screenColumns}
                        onMove={onMove}
                        onReorder={onReorder}
                        queue={
                            isTasks
                                ? { index, size: grouped.cards.length }
                                : null
                        }
                    />
                </span>
            ) : null}
        </li>
    );
}

type SectionBodyProps = {
    grouped: GroupedColumn;
    isFirstStage: boolean;
    screenColumns: BoardScreenColumn[];
    canPrioritize: boolean;
    canTrigger: boolean;
    boardsDictionary: BoardsDictionary;
    cardHref: (slug: string) => string;
    onMove: (card: CardDTO, destination: MoveDestination) => void;
    onReorder: (card: CardDTO, index: number) => void;
    cycleLinkOf?: (card: CardDTO) => CardCycleLink | null;
    notReady: NotReadyActions;
};

function SectionBody({
    grouped,
    isFirstStage,
    screenColumns,
    canPrioritize,
    canTrigger,
    boardsDictionary,
    cardHref,
    onMove,
    onReorder,
    cycleLinkOf,
    notReady,
}: SectionBodyProps) {
    const { column, cards } = grouped;
    if (isNotReadyColumn(column)) {
        return (
            <NotReadyCards
                boardsDictionary={boardsDictionary}
                cardHref={cardHref}
                cards={cards}
                {...notReady}
            />
        );
    }
    if (cards.length === 0) {
        return (
            <div className="flex items-center justify-center text-balance rounded-md border border-border border-dashed px-3 py-4 text-center text-muted-foreground text-xs">
                {emptyHintOf(
                    column,
                    isFirstStage,
                    canPrioritize,
                    boardsDictionary
                )}
            </div>
        );
    }
    const ListTag = column.lane === "tasks" ? "ol" : "ul";
    return (
        <ListTag className="flex flex-col divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
            {cards.map((card, index) => (
                <ListCardRow
                    boardsDictionary={boardsDictionary}
                    canPrioritize={canPrioritize}
                    canTrigger={canTrigger}
                    card={card}
                    cycleLink={cycleLinkOf?.(card) ?? null}
                    grouped={grouped}
                    href={cardHref(card.slug)}
                    index={index}
                    key={card.id}
                    onMove={(destination) => onMove(card, destination)}
                    onReorder={(target) => onReorder(card, target)}
                    screenColumns={screenColumns}
                />
            ))}
        </ListTag>
    );
}

function ListSection({
    grouped,
    isFirstStage,
    screenColumns,
    canPrioritize,
    canTrigger,
    boardsDictionary,
    cardHref,
    onMove,
    onReorder,
    cycleLinkOf,
    notReady,
}: {
    grouped: GroupedColumn;
    isFirstStage: boolean;
    screenColumns: BoardScreenColumn[];
    canPrioritize: boolean;
    canTrigger: boolean;
    boardsDictionary: BoardsDictionary;
    cardHref: (slug: string) => string;
    onMove: (card: CardDTO, destination: MoveDestination) => void;
    onReorder: (card: CardDTO, index: number) => void;
    cycleLinkOf?: (card: CardDTO) => CardCycleLink | null;
    notReady: NotReadyActions;
}) {
    const titleId = useId();
    const { column, cards } = grouped;
    const count = cards.length;
    const columnsCopy = boardsDictionary.board.columns;

    return (
        <Collapsible asChild defaultOpen={column.lane !== "done"}>
            <section
                aria-labelledby={titleId}
                className="flex flex-col gap-1.5"
            >
                <h2 className="font-semibold text-[13px]" id={titleId}>
                    <CollapsibleTrigger className="group flex h-8 w-full items-center gap-1.5 rounded-md px-2 text-left outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring [&[data-state=open]>svg]:rotate-180">
                        {boardColumnTitle(column, boardsDictionary)}
                        <span
                            aria-hidden
                            className="font-normal text-muted-foreground text-xs tabular-nums"
                        >
                            {count}
                        </span>
                        <span className="sr-only">
                            {count === 1
                                ? columnsCopy.countOne
                                : fillMessage(columnsCopy.countOther, {
                                      count,
                                  })}
                        </span>
                        <ChevronDownIcon
                            aria-hidden
                            className="ml-auto size-4 text-muted-foreground transition-transform duration-150 ease-(--ease-out)"
                        />
                    </CollapsibleTrigger>
                </h2>
                <CollapsibleContent>
                    <SectionBody
                        boardsDictionary={boardsDictionary}
                        canPrioritize={canPrioritize}
                        canTrigger={canTrigger}
                        cardHref={cardHref}
                        cycleLinkOf={cycleLinkOf}
                        grouped={grouped}
                        isFirstStage={isFirstStage}
                        notReady={notReady}
                        onMove={onMove}
                        onReorder={onReorder}
                        screenColumns={screenColumns}
                    />
                </CollapsibleContent>
            </section>
        </Collapsible>
    );
}

/** The board as one collapsible section per column; moving and reordering go through each row's menu. */
export function BoardListView({
    columns,
    canPrioritize,
    canTrigger,
    boardsDictionary,
    cardHref,
    onMove,
    onReorder,
    cycleLinkOf,
    notReady,
}: BoardListViewProps) {
    const { containerRef, setFocusTarget } = useMovedCardMenuFocus(columns);
    const screenColumns = columns.map(({ column }) => column);
    const tasksQueue =
        columns.find(({ column }) => column.lane === "tasks")?.cards ?? [];
    const firstStageId = screenColumns.find(
        (column) => column.lane === "stage"
    )?.id;

    return (
        <div className="flex flex-col gap-3" ref={containerRef}>
            {columns.map((grouped) => (
                <ListSection
                    boardsDictionary={boardsDictionary}
                    canPrioritize={canPrioritize}
                    canTrigger={canTrigger}
                    cardHref={cardHref}
                    cycleLinkOf={cycleLinkOf}
                    grouped={grouped}
                    isFirstStage={grouped.column.id === firstStageId}
                    key={grouped.column.id}
                    notReady={notReady}
                    onMove={(card, destination) => {
                        setFocusTarget({
                            cardId: card.id,
                            columnId: destination.column.id,
                            index: null,
                        });
                        onMove(card, destination);
                    }}
                    onReorder={(card, target) => {
                        const slugs = reorderedSlugs(
                            tasksQueue,
                            card.slug,
                            target
                        );
                        if (!slugs) {
                            return;
                        }
                        setFocusTarget({
                            cardId: card.id,
                            columnId: grouped.column.id,
                            index: target,
                        });
                        onReorder(card, slugs, target);
                    }}
                    screenColumns={screenColumns}
                />
            ))}
        </div>
    );
}
