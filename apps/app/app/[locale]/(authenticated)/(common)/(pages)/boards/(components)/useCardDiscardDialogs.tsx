"use client";

import {
    type CardReopenTarget,
    findDiscardStage,
    findStageConfig,
} from "@repo/kanban-contract";
import type { BoardViewDTO, CardDTO } from "@repo/sdk/src/types";
import { type ReactNode, useState } from "react";
import { useBoardCardCrud } from "../(hooks)/useBoardCardCrud";
import { useBoardAnnouncerStore } from "../(stores)/boardAnnouncerStore";
import { boardColumnTitle } from "./boardColumnTitle";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { DiscardCardDialog } from "./DiscardCardDialog";
import type { DiscardRequest } from "./discardCards";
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
    onDiscard: ((card: CardDTO, initialReason?: string) => void) | undefined;
    onDiscardAll:
        | ((cards: CardDTO[], initialReason?: string) => void)
        | undefined;
    onReopen: ((card: CardDTO) => void) | undefined;
    dialogs: ReactNode;
} {
    const boardId = board?.id ?? "";
    const { discardMutation, discardManyMutation, reopenMutation } =
        useBoardCardCrud(boardId);
    const announce = useBoardAnnouncerStore((state) => state.announce);
    const [discarding, setDiscarding] = useState<DiscardRequest | null>(null);
    const [reopening, setReopening] = useState<CardDTO | null>(null);
    const cardCopy = boardsDictionary.board.card;

    const openDiscard = (cards: CardDTO[], initialReason = "") =>
        setDiscarding({ cards, initialReason, outcome: null });
    const recordStage = board ? findDiscardStage(board.config) : undefined;

    const discardMany = async (cards: CardDTO[], reason: string) => {
        const outcome = await discardManyMutation.mutateAsync({
            cards,
            reason,
        });
        if (outcome.discarded > 0) {
            announce(
                fillMessage(
                    recordStage
                        ? cardCopy.discardStartedMany
                        : cardCopy.discardedMany,
                    {
                        count: outcome.discarded,
                        stage: recordStage?.column ?? "",
                    }
                )
            );
        }
        setDiscarding(
            outcome.refused.length === 0
                ? null
                : {
                      cards: outcome.refused.map((refusal) => refusal.card),
                      initialReason: reason,
                      outcome,
                  }
        );
    };

    const discard = async (cards: CardDTO[], reason: string) => {
        const [card] = cards;
        if (cards.length !== 1 || !card) {
            await discardMany(cards, reason);
            return;
        }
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
        onDiscard: canTrigger
            ? (card: CardDTO, initialReason?: string) =>
                  openDiscard([card], initialReason)
            : undefined,
        onDiscardAll: canTrigger ? openDiscard : undefined,
        onReopen: canTrigger ? setReopening : undefined,
        dialogs: board ? (
            <>
                <DiscardCardDialog
                    board={board}
                    boardsDictionary={boardsDictionary}
                    isPending={
                        discardMutation.isPending ||
                        discardManyMutation.isPending
                    }
                    onCancel={() => setDiscarding(null)}
                    onConfirm={discard}
                    request={discarding}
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
