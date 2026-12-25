"use client";

import { Badge } from "@repo/design-system/components/ui/badge";
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from "@repo/design-system/components/ui/collapsible";
import {
    ToggleGroup,
    ToggleGroupItem,
} from "@repo/design-system/components/ui/toggle-group";
import { cn } from "@repo/design-system/lib/utils";
import {
    type BoardConfig,
    type ColumnColor,
    draftStatus,
    isDeliveryReverted,
    pullRequestRequiresChecks,
} from "@repo/kanban-contract";
import type { CardDTO } from "@repo/sdk/src/types";
import { ChevronDownIcon } from "lucide-react";
import Link from "next/link";
import { memo, useCallback, useId, useState } from "react";
import { useLatest } from "@/shared/hooks/useLatest";
import { boardColumnTitle, columnCountText } from "./boardColumnTitle";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { CardLiveActivity } from "./CardLiveActivity";
import {
    CardMoveMenu,
    cardMenuAccess,
    type MoveDestination,
} from "./CardMoveMenu";
import { CardTurnBadge } from "./CardTurnBadge";
import { CycleBadge } from "./CycleBadge";
import type { CardCycleLink } from "./cardCycleMark";
import { columnColorClass, columnColorOf } from "./columnColor";
import { draftStatusBadge } from "./draftCardStatus";
import { emptyHintOf } from "./emptyHintOf";
import {
    type BoardScreenColumn,
    type GroupedColumn,
    isNotReadyColumn,
    reorderedSlugs,
} from "./groupCardsByColumn";
import { type NotReadyActions, NotReadyCards } from "./NotReadyCards";
import { PullRequestReviewBadge } from "./PullRequestReviewBadge";
import { SpecStatusBadge } from "./SpecStatusBadge";
import { StageResultBadge } from "./StageResultBadge";
import { latestStageResult, sortByStageResult } from "./stageResults";
import { TurnActorIcon } from "./TurnActorIcon";
import { draftTurnActor } from "./turnActor";
import { useMovedCardMenuFocus } from "./useMovedCardMenuFocus";
import { useOpenDetail } from "./useOpenDetail";
import { useScreenColumns } from "./useScreenColumns";

type BoardListViewProps = {
    columns: GroupedColumn[];
    columnColors: Record<string, ColumnColor>;
    canPrioritize: boolean;
    canTrigger: boolean;
    config: BoardConfig;
    boardsDictionary: BoardsDictionary;
    cardHref: (slug: string) => string;
    onMove: (card: CardDTO, destination: MoveDestination) => void;
    onReorder: (card: CardDTO, slugs: string[], index: number) => void;
    cycleLinkOf?: (card: CardDTO) => CardCycleLink | null;
    notReady: NotReadyActions;
    /** A filter is on: the empty hint names the filter, and reordering Tasks is off. */
    filterActive?: boolean;
    onDiscard?: (card: CardDTO) => void;
    onReopen?: (card: CardDTO) => void;
};

const LIST_ORDERS = ["board", "result"] as const;
type ListOrder = (typeof LIST_ORDERS)[number];

type MoveCard = (card: CardDTO, destination: MoveDestination) => void;
type ReorderCard = (card: CardDTO, columnId: string, index: number) => void;

type ListCardRowProps = {
    card: CardDTO;
    index: number;
    column: BoardScreenColumn;
    columnSize: number;
    reorderLocked: boolean;
    screenColumns: BoardScreenColumn[];
    canPrioritize: boolean;
    canTrigger: boolean;
    config: BoardConfig;
    boardsDictionary: BoardsDictionary;
    href: string;
    cycleLinkOf?: (card: CardDTO) => CardCycleLink | null;
    onMoveCard: MoveCard;
    onReorderCard: ReorderCard;
    onDiscard?: (card: CardDTO) => void;
    onReopen?: (card: CardDTO) => void;
    /** Whether any card on the board has a result, so every row keeps the same slot for it. */
    resultSlot: boolean;
};

function RowBadges({
    card,
    cycleLink,
    boardsDictionary,
    requireChecks,
}: {
    card: CardDTO;
    cycleLink: CardCycleLink | null;
    boardsDictionary: BoardsDictionary;
    requireChecks: boolean;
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
            {isDeliveryReverted(card) ? (
                <Badge variant="warning">{cardCopy.reverted}</Badge>
            ) : null}
            {card.doneBySync ? (
                <Badge variant="outline">{cardCopy.doneBySync}</Badge>
            ) : null}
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
            <PullRequestReviewBadge
                boardsDictionary={boardsDictionary}
                card={card}
            />
            <CycleBadge boardsDictionary={boardsDictionary} link={cycleLink} />
            {card.orphan ? (
                <Badge variant="outline">{cardCopy.orphan}</Badge>
            ) : null}
        </>
    );
}

function DiscardReason({
    card,
    boardsDictionary,
}: {
    card: CardDTO;
    boardsDictionary: BoardsDictionary;
}) {
    if (card.lane !== "discarded" || !card.discard) {
        return null;
    }
    return (
        <p
            className="line-clamp-2 basis-full break-words text-muted-foreground text-xs"
            title={card.discard.reason}
        >
            {fillMessage(boardsDictionary.board.card.discardedReason, {
                reason: card.discard.reason,
            })}
        </p>
    );
}

/** A fixed-width slot on `md+`, so the badges line up from row to row; an empty one takes no room on mobile. */
function RowResult({
    card,
    config,
    boardsDictionary,
}: {
    card: CardDTO;
    config: BoardConfig;
    boardsDictionary: BoardsDictionary;
}) {
    const latest = latestStageResult(card);
    return (
        <div
            className={cn(
                "min-w-0 md:flex md:w-44 md:shrink-0",
                latest ? "flex" : "hidden"
            )}
        >
            {latest ? (
                <StageResultBadge
                    boardsDictionary={boardsDictionary}
                    config={config}
                    result={latest}
                />
            ) : null}
        </div>
    );
}

function ListCardRow({
    card,
    index,
    column,
    columnSize,
    reorderLocked,
    screenColumns,
    canPrioritize,
    canTrigger,
    config,
    boardsDictionary,
    href,
    cycleLinkOf,
    onMoveCard,
    onReorderCard,
    onDiscard,
    onReopen,
    resultSlot,
}: ListCardRowProps) {
    const { onDetailClick } = useOpenDetail();
    const isTasks = column.lane === "tasks";
    const { canMove, hasMenu } = cardMenuAccess(
        card,
        canPrioritize,
        !!onDiscard
    );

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
                <Link
                    className="min-w-0 break-words rounded-xs font-medium text-[13px] leading-5 outline-none hover:underline hover:underline-offset-2 focus-visible:ring-2 focus-visible:ring-ring"
                    data-card-link={card.id}
                    href={href}
                    onClick={onDetailClick(
                        { kind: "card", slug: card.slug },
                        href
                    )}
                >
                    {card.title}
                </Link>
            </div>
            {resultSlot ? (
                <RowResult
                    boardsDictionary={boardsDictionary}
                    card={card}
                    config={config}
                />
            ) : null}
            <div className="flex flex-wrap items-center gap-1">
                <RowBadges
                    boardsDictionary={boardsDictionary}
                    card={card}
                    cycleLink={cycleLinkOf?.(card) ?? null}
                    requireChecks={pullRequestRequiresChecks(config)}
                />
            </div>
            <CardLiveActivity
                boardsDictionary={boardsDictionary}
                card={card}
                className="basis-full"
            />
            <DiscardReason boardsDictionary={boardsDictionary} card={card} />
            {hasMenu ? (
                <span className="contents" data-card-menu={card.id}>
                    <CardMoveMenu
                        boardsDictionary={boardsDictionary}
                        canTrigger={canTrigger}
                        card={card}
                        columns={canMove ? screenColumns : []}
                        config={config}
                        onDiscard={onDiscard && (() => onDiscard(card))}
                        onMove={(destination) => onMoveCard(card, destination)}
                        onReopen={onReopen && (() => onReopen(card))}
                        onReorder={(target) =>
                            onReorderCard(card, column.id, target)
                        }
                        queue={
                            isTasks && canMove && !reorderLocked
                                ? { index, size: columnSize }
                                : null
                        }
                    />
                </span>
            ) : null}
        </li>
    );
}

const MemoizedListCardRow = memo(ListCardRow);

type SectionBodyProps = {
    column: BoardScreenColumn;
    cards: CardDTO[];
    total?: number;
    sourceIndexes?: ReadonlyMap<string, number>;
    filterActive: boolean;
    isFirstStage: boolean;
    screenColumns: BoardScreenColumn[];
    canPrioritize: boolean;
    canTrigger: boolean;
    config: BoardConfig;
    boardsDictionary: BoardsDictionary;
    cardHref: (slug: string) => string;
    onMoveCard: MoveCard;
    onReorderCard: ReorderCard;
    cycleLinkOf?: (card: CardDTO) => CardCycleLink | null;
    notReady: NotReadyActions;
    onDiscard?: (card: CardDTO) => void;
    onReopen?: (card: CardDTO) => void;
    resultSlot: boolean;
};

function SectionBody({
    column,
    cards,
    sourceIndexes,
    filterActive,
    isFirstStage,
    screenColumns,
    canPrioritize,
    canTrigger,
    config,
    boardsDictionary,
    cardHref,
    onMoveCard,
    onReorderCard,
    cycleLinkOf,
    notReady,
    onDiscard,
    onReopen,
    resultSlot,
}: SectionBodyProps) {
    if (cards.length === 0) {
        return (
            <div className="flex items-center justify-center text-balance rounded-md border border-border border-dashed px-3 py-4 text-center text-muted-foreground text-xs">
                {filterActive
                    ? boardsDictionary.board.columns.empty.filtered
                    : emptyHintOf(
                          column,
                          isFirstStage,
                          canPrioritize,
                          boardsDictionary
                      )}
            </div>
        );
    }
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
    const ListTag = column.lane === "tasks" ? "ol" : "ul";
    return (
        <ListTag className="flex flex-col divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
            {cards.map((card, index) => (
                <MemoizedListCardRow
                    boardsDictionary={boardsDictionary}
                    canPrioritize={canPrioritize}
                    canTrigger={canTrigger}
                    card={card}
                    column={column}
                    columnSize={cards.length}
                    config={config}
                    cycleLinkOf={cycleLinkOf}
                    href={cardHref(card.slug)}
                    index={sourceIndexes?.get(card.id) ?? index}
                    key={card.id}
                    onDiscard={onDiscard}
                    onMoveCard={onMoveCard}
                    onReopen={onReopen}
                    onReorderCard={onReorderCard}
                    reorderLocked={filterActive}
                    resultSlot={resultSlot}
                    screenColumns={screenColumns}
                />
            ))}
        </ListTag>
    );
}

function ListSection({
    color,
    ...props
}: SectionBodyProps & { color: ColumnColor | null }) {
    const { column, cards, total, boardsDictionary } = props;
    const titleId = useId();
    const countText = columnCountText(cards.length, total, boardsDictionary);

    return (
        <Collapsible
            asChild
            defaultOpen={column.lane !== "done" && column.lane !== "discarded"}
        >
            <section
                aria-labelledby={titleId}
                className="flex flex-col gap-1.5"
            >
                <h2 className="font-semibold text-[13px]" id={titleId}>
                    <CollapsibleTrigger className="group flex h-8 w-full items-center gap-1.5 rounded-md px-2 text-left outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring [&[data-state=open]>svg]:rotate-180">
                        <span
                            className={cn(
                                "rounded-md px-2 py-0.5",
                                columnColorClass(color)
                            )}
                        >
                            {boardColumnTitle(column, boardsDictionary)}
                        </span>
                        <span
                            aria-hidden
                            className="font-normal text-muted-foreground text-xs tabular-nums"
                        >
                            {countText.visible}
                        </span>
                        <span className="sr-only">{countText.label}</span>
                        <ChevronDownIcon
                            aria-hidden
                            className="ml-auto size-4 text-muted-foreground transition-transform duration-150 ease-(--ease-out)"
                        />
                    </CollapsibleTrigger>
                </h2>
                <CollapsibleContent>
                    <SectionBody {...props} />
                </CollapsibleContent>
            </section>
        </Collapsible>
    );
}

/** The board as one collapsible section per column; moving and reordering go through each row's menu. */
export function BoardListView({
    columns,
    columnColors,
    canPrioritize,
    canTrigger,
    config,
    boardsDictionary,
    cardHref,
    onMove,
    onReorder,
    cycleLinkOf,
    notReady,
    filterActive = false,
    onDiscard,
    onReopen,
}: BoardListViewProps) {
    const { containerRef, setFocusTarget } = useMovedCardMenuFocus(columns);
    const screenColumns = useScreenColumns(columns);
    const firstStageId = screenColumns.find(
        (column) => column.lane === "stage"
    )?.id;
    const latest = useLatest({ columns, onMove, onReorder, filterActive });
    const [order, setOrder] = useState<ListOrder>("board");
    const sortCopy = boardsDictionary.board.view.sort;
    const hasResults = columns.some(({ cards }) =>
        cards.some((card) => latestStageResult(card) !== null)
    );
    const byResult = hasResults && order === "result";

    const onMoveCard = useCallback(
        (card: CardDTO, destination: MoveDestination) => {
            setFocusTarget({
                cardId: card.id,
                columnId: destination.column.id,
                index: null,
            });
            latest.current.onMove(card, destination);
        },
        [latest, setFocusTarget]
    );

    const onReorderCard = useCallback(
        (card: CardDTO, columnId: string, index: number) => {
            const {
                columns: current,
                onReorder: reorder,
                filterActive: locked,
            } = latest.current;
            if (locked) {
                return;
            }
            const tasksQueue =
                current.find(({ column }) => column.lane === "tasks")?.cards ??
                [];
            const slugs = reorderedSlugs(tasksQueue, card.slug, index);
            if (!slugs) {
                return;
            }
            setFocusTarget({ cardId: card.id, columnId, index });
            reorder(card, slugs, index);
        },
        [latest, setFocusTarget]
    );

    return (
        <div className="flex flex-col gap-3" ref={containerRef}>
            {hasResults ? (
                <ToggleGroup
                    aria-label={sortCopy.label}
                    className="h-8 gap-0.5 self-start rounded-md bg-muted p-0.5 max-md:h-11"
                    onValueChange={(next) => {
                        if (next === "board" || next === "result") {
                            setOrder(next);
                        }
                    }}
                    spacing={1}
                    type="single"
                    value={order}
                >
                    {LIST_ORDERS.map((option) => (
                        <ToggleGroupItem
                            className="h-7 min-w-0 rounded-sm px-2.5 text-[13px] text-muted-foreground hover:bg-transparent hover:text-foreground data-[state=on]:bg-card data-[state=on]:text-foreground data-[state=on]:shadow-xs max-md:h-10 max-md:px-3 dark:data-[state=on]:bg-accent"
                            key={option}
                            value={option}
                        >
                            {sortCopy[option]}
                        </ToggleGroupItem>
                    ))}
                </ToggleGroup>
            ) : null}
            {columns.map(({ cards, total, sourceIndexes }, columnIndex) => {
                const column = screenColumns[columnIndex];
                return (
                    <ListSection
                        boardsDictionary={boardsDictionary}
                        canPrioritize={canPrioritize}
                        canTrigger={canTrigger}
                        cardHref={cardHref}
                        cards={
                            byResult &&
                            column.lane !== "tasks" &&
                            !isNotReadyColumn(column)
                                ? sortByStageResult(cards)
                                : cards
                        }
                        color={columnColorOf(column.id, columnColors)}
                        column={column}
                        config={config}
                        cycleLinkOf={cycleLinkOf}
                        filterActive={filterActive}
                        isFirstStage={column.id === firstStageId}
                        key={column.id}
                        notReady={notReady}
                        onDiscard={onDiscard}
                        onMoveCard={onMoveCard}
                        onReopen={onReopen}
                        onReorderCard={onReorderCard}
                        resultSlot={hasResults}
                        screenColumns={screenColumns}
                        sourceIndexes={sourceIndexes}
                        total={total}
                    />
                );
            })}
        </div>
    );
}
