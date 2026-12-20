"use client";

import {
    type BoardConfig,
    type ColumnColor,
    pullRequestRequiresChecks,
} from "@repo/kanban-contract";
import type { CardDTO } from "@repo/sdk/src/types";
import {
    type DragEvent,
    memo,
    type ReactNode,
    useCallback,
    useEffect,
} from "react";
import { useShallow } from "zustand/react/shallow";
import { useLatest } from "@/shared/hooks/useLatest";
import {
    type BoardDragState,
    useBoardDragStore,
} from "../(stores)/boardDragStore";
import { BoardCardItem } from "./BoardCardItem";
import { BoardColumn } from "./BoardColumn";
import type { BoardsDictionary } from "./boardConfigIssueMessage";
import {
    CardMoveMenu,
    cardMenuAccess,
    type MoveDestination,
} from "./CardMoveMenu";
import type { CardCycleLink } from "./cardCycleMark";
import { columnColorOf } from "./columnColor";
import { DiscardedColumn } from "./DiscardedColumn";
import { emptyHintOf } from "./emptyHintOf";
import {
    type BoardScreenColumn,
    type GroupedColumn,
    isCardInColumn,
    isDiscardedColumn,
    isNotReadyColumn,
    moveTargetOf,
    reorderedSlugs,
} from "./groupCardsByColumn";
import { blockedColumnsOf, moveRefusalOf } from "./moveRefusal";
import { type NotReadyActions, NotReadyCards } from "./NotReadyCards";
import { useFillViewport } from "./useFillViewport";
import { useMovedCardMenuFocus } from "./useMovedCardMenuFocus";
import { useScreenColumns } from "./useScreenColumns";

type BoardColumnsProps = {
    columns: GroupedColumn[];
    columnColors: Record<string, ColumnColor>;
    canPrioritize: boolean;
    /** Can trigger and an executor exists: stage columns take drops. */
    canTrigger: boolean;
    config: BoardConfig;
    boardsDictionary: BoardsDictionary;
    cardHref: (slug: string) => string;
    /** Run state, reason and buttons drawn under each card. */
    renderRunControls?: (card: CardDTO) => ReactNode;
    onMove: (card: CardDTO, destination: MoveDestination) => void;
    onReorder: (card: CardDTO, slugs: string[], index: number) => void;
    /** Opens the new spec dialog from the Drafts column; absent for who cannot start one. */
    onNewDraft?: () => void;
    /** The cycle link drawn on each card that a cycle runs or queues. */
    cycleLinkOf?: (card: CardDTO) => CardCycleLink | null;
    notReady: NotReadyActions;
    /** A filter is on: the empty hint names the filter, and reordering Tasks is off. */
    filterActive?: boolean;
    /** Open the discard and reopen dialogs; absent for who cannot trigger. */
    onDiscard?: (card: CardDTO) => void;
    onReopen?: (card: CardDTO) => void;
};

const DRAG_TYPE = "text/plain";

function canDropOn(
    {
        dragging,
        blockedColumns,
    }: Pick<BoardDragState, "dragging" | "blockedColumns">,
    column: BoardScreenColumn,
    canTrigger: boolean
): boolean {
    return (
        dragging !== null &&
        moveTargetOf(column) !== null &&
        !(column.id in blockedColumns) &&
        (column.lane !== "stage" || canTrigger) &&
        (column.lane === "tasks" || !isCardInColumn(dragging, column))
    );
}

type ColumnCardProps = {
    card: CardDTO;
    index: number;
    column: BoardScreenColumn;
    /** How many cards the column holds; the Tasks menu uses it for the queue position. */
    columnSize: number;
    reorderLocked: boolean;
    screenColumns: BoardScreenColumn[];
    canPrioritize: boolean;
    canTrigger: boolean;
    config: BoardConfig;
    boardsDictionary: BoardsDictionary;
    href: string;
    renderRunControls?: (card: CardDTO) => ReactNode;
    cycleLinkOf?: (card: CardDTO) => CardCycleLink | null;
    onCardDragStart: (card: CardDTO) => void;
    onDragEnd: () => void;
    onDropOnCard: (column: BoardScreenColumn, index: number) => void;
    onMoveCard: (card: CardDTO, destination: MoveDestination) => void;
    onReorderCard: (card: CardDTO, columnId: string, index: number) => void;
    onDiscard?: (card: CardDTO) => void;
    onReopen?: (card: CardDTO) => void;
};

function ColumnCard({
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
    renderRunControls,
    cycleLinkOf,
    onCardDragStart,
    onDragEnd,
    onDropOnCard,
    onMoveCard,
    onReorderCard,
    onDiscard,
    onReopen,
}: ColumnCardProps) {
    const isDragging = useBoardDragStore(
        (state) => state.dragging?.id === card.id
    );
    const hasArrived = useBoardDragStore(
        (state) =>
            state.arrived?.cardId === card.id &&
            state.arrived.columnId === column.id
    );
    const isTasks = column.lane === "tasks";
    const { canMove, hasMenu } = cardMenuAccess(
        card,
        canPrioritize,
        !!onDiscard
    );
    const menu = hasMenu ? (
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
                onReorder={(target) => onReorderCard(card, column.id, target)}
                queue={
                    isTasks && canMove && !reorderLocked
                        ? { index, size: columnSize }
                        : null
                }
            />
        </span>
    ) : null;

    return (
        <li>
            <BoardCardItem
                boardsDictionary={boardsDictionary}
                card={card}
                config={config}
                cycleLink={cycleLinkOf?.(card) ?? null}
                draggable={canMove}
                hasArrived={hasArrived}
                href={href}
                isDragging={isDragging}
                menu={menu}
                onDragEnd={onDragEnd}
                onDragOver={
                    isTasks
                        ? (event: DragEvent<HTMLElement>) => {
                              if (
                                  canDropOn(
                                      useBoardDragStore.getState(),
                                      column,
                                      canTrigger
                                  )
                              ) {
                                  event.preventDefault();
                              }
                          }
                        : undefined
                }
                onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = "move";
                    event.dataTransfer.setData(DRAG_TYPE, card.slug);
                    onCardDragStart(card);
                }}
                onDrop={
                    isTasks
                        ? (event: DragEvent<HTMLElement>) => {
                              event.preventDefault();
                              event.stopPropagation();
                              onDropOnCard(column, index);
                          }
                        : undefined
                }
                position={isTasks ? index + 1 : null}
                requireChecks={pullRequestRequiresChecks(config)}
                runControls={renderRunControls?.(card)}
            />
        </li>
    );
}

const MemoizedColumnCard = memo(ColumnCard);

/**
 * The columns of the board. The mouse drags with the browser's native drag and drop; the
 * "⋯" menu of each card does the same by keyboard and on touch screens, where native
 * dragging does not fire.
 */
export function BoardColumns({
    columns,
    columnColors,
    canPrioritize,
    canTrigger,
    config,
    boardsDictionary,
    cardHref,
    renderRunControls,
    onMove,
    onReorder,
    onNewDraft,
    cycleLinkOf,
    notReady,
    filterActive = false,
    onDiscard,
    onReopen,
}: BoardColumnsProps) {
    const { start, over, leave, arrive, end, reset } = useBoardDragStore(
        useShallow((state) => ({
            start: state.start,
            over: state.over,
            leave: state.leave,
            arrive: state.arrive,
            end: state.end,
            reset: state.reset,
        }))
    );
    const { containerRef, setFocusTarget } = useMovedCardMenuFocus(columns);
    useFillViewport(containerRef);
    const screenColumns = useScreenColumns(columns);
    const firstStageId = screenColumns.find(
        (column) => column.lane === "stage"
    )?.id;
    const latest = useLatest({
        columns,
        canTrigger,
        config,
        onMove,
        onReorder,
        filterActive,
    });

    useEffect(() => reset, [reset]);

    const reorderTo = useCallback(
        (card: CardDTO, index: number): boolean => {
            const {
                columns: current,
                onReorder: reorder,
                filterActive: locked,
            } = latest.current;
            if (locked) {
                return false;
            }
            const tasksQueue =
                current.find(({ column }) => column.lane === "tasks")?.cards ??
                [];
            const slugs = reorderedSlugs(tasksQueue, card.slug, index);
            if (slugs) {
                reorder(card, slugs, index);
            }
            return slugs !== null;
        },
        [latest]
    );

    const dropOn = useCallback(
        (column: BoardScreenColumn, index: number | null) => {
            const { dragging } = useBoardDragStore.getState();
            end();
            const {
                columns: current,
                canTrigger: canTriggerNow,
                config: configNow,
                onMove: move,
            } = latest.current;
            const cards = current.flatMap((item) => item.cards);
            const card =
                dragging && cards.find((item) => item.id === dragging.id);
            if (!card) {
                return;
            }
            if (column.lane === "tasks" && card.lane === "tasks") {
                const queueSize =
                    current.find((item) => item.column.lane === "tasks")?.cards
                        .length ?? 0;
                reorderTo(card, index ?? queueSize - 1);
                return;
            }
            const target = moveTargetOf(column);
            if (
                target &&
                !isCardInColumn(card, column) &&
                moveRefusalOf(card, column, configNow) === null &&
                (target.lane !== "stage" || canTriggerNow)
            ) {
                arrive(card.id, column.id);
                move(card, { column, target });
            }
        },
        [arrive, end, latest, reorderTo]
    );

    const onCardDragStart = useCallback(
        (card: CardDTO) => {
            setFocusTarget(null);
            start(
                card,
                blockedColumnsOf(card, screenColumns, latest.current.config)
            );
        },
        [latest, screenColumns, setFocusTarget, start]
    );

    const onMoveCard = useCallback(
        (card: CardDTO, destination: MoveDestination) => {
            setFocusTarget({
                cardId: card.id,
                columnId: destination.column.id,
                index: null,
            });
            arrive(card.id, destination.column.id);
            latest.current.onMove(card, destination);
        },
        [arrive, latest, setFocusTarget]
    );

    const onReorderCard = useCallback(
        (card: CardDTO, columnId: string, index: number) => {
            if (reorderTo(card, index)) {
                setFocusTarget({ cardId: card.id, columnId, index });
            }
        },
        [reorderTo, setFocusTarget]
    );

    return (
        <div
            className="md:-mb-4 relative flex h-[calc(100dvh-var(--board-top,18rem)-1rem)] snap-x snap-mandatory items-stretch gap-3 overflow-x-auto overscroll-x-contain pb-3 max-md:min-h-96 md:snap-none"
            ref={containerRef}
        >
            {columns.map(({ cards, total, sourceIndexes }, columnIndex) => {
                const column = screenColumns[columnIndex];
                const ColumnShell = isDiscardedColumn(column)
                    ? DiscardedColumn
                    : BoardColumn;
                return (
                    <ColumnShell
                        boardsDictionary={boardsDictionary}
                        color={columnColorOf(column.id, columnColors)}
                        column={column}
                        count={cards.length}
                        emptyHint={
                            filterActive
                                ? boardsDictionary.board.columns.empty.filtered
                                : emptyHintOf(
                                      column,
                                      column.id === firstStageId,
                                      canPrioritize,
                                      boardsDictionary
                                  )
                        }
                        key={column.id}
                        onAdd={
                            column.lane === "drafts" ? onNewDraft : undefined
                        }
                        onDragLeave={() => leave(column.id)}
                        onDragOver={(event) => {
                            if (
                                !canDropOn(
                                    useBoardDragStore.getState(),
                                    column,
                                    canTrigger
                                )
                            ) {
                                return;
                            }
                            event.preventDefault();
                            event.dataTransfer.dropEffect = "move";
                            over(column.id);
                        }}
                        onDrop={(event) => {
                            event.preventDefault();
                            dropOn(column, null);
                        }}
                        total={total}
                    >
                        {isNotReadyColumn(column) ? (
                            <NotReadyCards
                                boardsDictionary={boardsDictionary}
                                cardHref={cardHref}
                                cards={cards}
                                {...notReady}
                            />
                        ) : (
                            cards.map((card, index) => (
                                <MemoizedColumnCard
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
                                    onCardDragStart={onCardDragStart}
                                    onDiscard={onDiscard}
                                    onDragEnd={end}
                                    onDropOnCard={dropOn}
                                    onMoveCard={onMoveCard}
                                    onReopen={onReopen}
                                    onReorderCard={onReorderCard}
                                    renderRunControls={renderRunControls}
                                    reorderLocked={filterActive}
                                    screenColumns={screenColumns}
                                />
                            ))
                        )}
                    </ColumnShell>
                );
            })}
        </div>
    );
}
