"use client";

import {
    type ActionMenuItem,
    ActionsMenu,
} from "@repo/design-system/components/ui/action-menu";
import {
    type BoardConfig,
    cardDiscardRefusal,
    cardReopenRefusal,
    isDiscardedOrDiscarding,
    stageOrderRefusal,
} from "@repo/kanban-contract";
import type { CardDTO } from "@repo/sdk/src/types";
import {
    ArrowDownIcon,
    ArrowRightIcon,
    ArrowUpIcon,
    ArrowUpToLineIcon,
    Trash2Icon,
    Undo2Icon,
} from "lucide-react";
import { boardColumnTitle } from "./boardColumnTitle";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import {
    type BoardScreenColumn,
    type ColumnTarget,
    isCardInColumn,
    moveTargetOf,
} from "./groupCardsByColumn";

export type MoveDestination = {
    column: BoardScreenColumn;
    target: ColumnTarget;
};

type CardMoveMenuProps = {
    card: CardDTO;
    columns: BoardScreenColumn[];
    config: BoardConfig;
    /** Position of the card in Tasks (0 on top) and the queue size; only for Tasks cards. */
    queue: { index: number; size: number } | null;
    /** Stage columns are offered only when the person can trigger a stage here. */
    canTrigger: boolean;
    boardsDictionary: BoardsDictionary;
    onMove: (destination: MoveDestination) => void;
    onReorder: (index: number) => void;
    onDiscard?: () => void;
    onReopen?: () => void;
};

const ICON_CLASS = "size-4";

/** Moving needs `canPrioritize`; the menu itself also shows for who can only discard or reopen. */
export function cardMenuAccess(
    card: CardDTO,
    canPrioritize: boolean,
    hasDiscardActions: boolean
) {
    const idle = card.activeRunId === null && card.lane !== "drafts";
    return {
        canMove: canPrioritize && idle && !isDiscardedOrDiscarding(card),
        hasMenu: idle && (canPrioritize || hasDiscardActions),
    };
}

/** The keyboard and touch path for everything dragging does. */
export function CardMoveMenu({
    card,
    columns,
    config,
    queue,
    canTrigger,
    boardsDictionary,
    onMove,
    onReorder,
    onDiscard,
    onReopen,
}: CardMoveMenuProps) {
    const cardCopy = boardsDictionary.board.card;
    const items: ActionMenuItem[] = [];

    if (queue && queue.index > 0) {
        items.push(
            {
                icon: <ArrowUpToLineIcon aria-hidden className={ICON_CLASS} />,
                key: "move-top",
                label: cardCopy.moveTop,
                onClick: () => onReorder(0),
            },
            {
                icon: <ArrowUpIcon aria-hidden className={ICON_CLASS} />,
                key: "move-up",
                label: cardCopy.moveUp,
                onClick: () => onReorder(queue.index - 1),
            }
        );
    }
    if (queue && queue.index < queue.size - 1) {
        items.push({
            icon: <ArrowDownIcon aria-hidden className={ICON_CLASS} />,
            key: "move-down",
            label: cardCopy.moveDown,
            onClick: () => onReorder(queue.index + 1),
        });
    }

    for (const column of columns) {
        const target = moveTargetOf(column);
        if (
            !target ||
            isCardInColumn(card, column) ||
            (target.lane === "stage" && !canTrigger) ||
            stageOrderRefusal(card, target, config) !== null
        ) {
            continue;
        }
        items.push({
            icon: <ArrowRightIcon aria-hidden className={ICON_CLASS} />,
            key: `move-to-${column.id}`,
            label: fillMessage(cardCopy.moveTo, {
                column: boardColumnTitle(column, boardsDictionary),
            }),
            onClick: () => onMove({ column, target }),
        });
    }

    if (onReopen && cardReopenRefusal(card) === null) {
        items.push({
            icon: <Undo2Icon aria-hidden className={ICON_CLASS} />,
            key: "reopen",
            label: cardCopy.reopen,
            onClick: onReopen,
        });
    }
    if (onDiscard && cardDiscardRefusal(card) === null) {
        items.push({
            icon: <Trash2Icon aria-hidden className={ICON_CLASS} />,
            key: "discard",
            label: cardCopy.discard,
            onClick: onDiscard,
        });
    }

    if (items.length === 0) {
        return null;
    }
    return (
        <ActionsMenu
            className="-my-1 -mr-1.5"
            items={items}
            triggerLabel={fillMessage(cardCopy.actions, { title: card.title })}
        />
    );
}
