"use client";

import { type CardReopenTarget, findStageConfig } from "@repo/kanban-contract";
import type { BoardViewDTO, CardDTO } from "@repo/sdk/src/types";
import { type ReactNode, useState } from "react";
import { useBoardCardCrud } from "../(hooks)/useBoardCardCrud";
import { useBoardAnnouncerStore } from "../(stores)/boardAnnouncerStore";
import { boardColumnTitle } from "./boardColumnTitle";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { DiscardCardDialog } from "./DiscardCardDialog";
import { groupCardsByColumn } from "./groupCardsByColumn";
import { ReopenCardDialog } from "./ReopenCardDialog";

/** The discard and reopen dialogs of a board and the callbacks that open them for a card. */
export function useCardDiscardDialogs({
    board,
    boardsDictionary,
    canTrigger = true,
}: {
    board: BoardViewDTO | undefined;
    boardsDictionary: BoardsDictionary;
    /** Without it the callbacks are absent and the screen draws no discard or reopen entry. */
    canTrigger?: boolean;
}): {
    onDiscard: ((card: CardDTO) => void) | undefined;
    onReopen: ((card: CardDTO) => void) | undefined;
    dialogs: ReactNode;
} {
    const boardId = board?.id ?? "";
    const { discardMutation, reopenMutation } = useBoardCardCrud(boardId);
    const announce = useBoardAnnouncerStore((state) => state.announce);
    const [discarding, setDiscarding] = useState<CardDTO | null>(null);
    const [reopening, setReopening] = useState<CardDTO | null>(null);
    const cardCopy = boardsDictionary.board.card;

    const discard = async (card: CardDTO, reason: string) => {
        const stored = await discardMutation.mutateAsync({ card, reason });
        setDiscarding(null);
        announce(
            fillMessage(
                stored.discard?.pending
                    ? cardCopy.discardStarted
                    : cardCopy.discarded,
                {
                    title: card.title,
                    stage:
                        (board &&
                            stored.stageKey &&
                            findStageConfig(board.config, stored.stageKey)
                                ?.column) ||
                        (stored.stageKey ?? ""),
                }
            )
        );
    };

    const reopen = async (card: CardDTO, target: CardReopenTarget) => {
        const stored = await reopenMutation.mutateAsync({ card, target });
        setReopening(null);
        const column = board
            ? groupCardsByColumn([stored], board.config).columns.find(
                  (grouped) => grouped.cards.length > 0
              )?.column
            : undefined;
        announce(
            fillMessage(cardCopy.reopened, {
                title: card.title,
                column: column
                    ? boardColumnTitle(column, boardsDictionary)
                    : "",
            })
        );
    };

    return {
        onDiscard: canTrigger ? setDiscarding : undefined,
        onReopen: canTrigger ? setReopening : undefined,
        dialogs: board ? (
            <>
                <DiscardCardDialog
                    board={board}
                    boardsDictionary={boardsDictionary}
                    card={discarding}
                    isPending={discardMutation.isPending}
                    onCancel={() => setDiscarding(null)}
                    onConfirm={discard}
                />
                <ReopenCardDialog
                    board={board}
                    boardsDictionary={boardsDictionary}
                    card={reopening}
                    isPending={reopenMutation.isPending}
                    onCancel={() => setReopening(null)}
                    onConfirm={reopen}
                />
            </>
        ) : null,
    };
}
