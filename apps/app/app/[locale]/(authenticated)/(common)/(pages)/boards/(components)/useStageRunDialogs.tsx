"use client";

import type { CardDTO } from "@repo/sdk/src/types";
import { useCallback } from "react";
import { useLatest } from "@/shared/hooks/useLatest";
import { useBoardCardCrud } from "../(hooks)/useBoardCardCrud";
import { useBoardAnnouncerStore } from "../(stores)/boardAnnouncerStore";
import { useStageRunDialogStore } from "../(stores)/stageRunDialogStore";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import type { CardRunCommand } from "./CardRunControls";

/**
 * What a card's run buttons do. "Run now" and "continue" start at once; every other command
 * opens the confirmation that `StageRunDialogs` draws, on the board and on the card detail
 * alike. The command keeps one identity across renders, so the memoized cards that receive
 * it do not re-render when a mutation changes state.
 */
export function useStageRunDialogs({
    boardId,
    boardsDictionary,
}: {
    boardId: string;
    boardsDictionary: BoardsDictionary;
}): { onCommand: (card: CardDTO, command: CardRunCommand) => void } {
    const { runNowMutation, continueMutation } = useBoardCardCrud(boardId);
    const runNow = useLatest(runNowMutation);
    const continueStage = useLatest(continueMutation);
    const requestTrigger = useStageRunDialogStore(
        (state) => state.requestTrigger
    );
    const requestStop = useStageRunDialogStore((state) => state.requestStop);
    const announce = useBoardAnnouncerStore((state) => state.announce);

    const onCommand = useCallback(
        (card: CardDTO, command: CardRunCommand) => {
            if (command === "run_now") {
                if (runNow.current.isPending) {
                    return;
                }
                runNow.current.mutate(card, {
                    onSuccess: () =>
                        announce(
                            fillMessage(
                                boardsDictionary.board.card.startedNow,
                                {
                                    title: card.title,
                                }
                            )
                        ),
                });
                return;
            }
            if (command === "continue") {
                if (continueStage.current.isPending) {
                    return;
                }
                continueStage.current.mutate(card, {
                    onSuccess: () =>
                        announce(
                            fillMessage(boardsDictionary.board.card.continued, {
                                title: card.title,
                            })
                        ),
                });
                return;
            }
            if (command === "stop") {
                requestStop(card);
                return;
            }
            if (card.stageKey !== null) {
                requestTrigger({
                    card,
                    stageKey: card.stageKey,
                    kind: command,
                });
            }
        },
        [
            announce,
            boardsDictionary,
            continueStage,
            requestStop,
            requestTrigger,
            runNow,
        ]
    );

    return { onCommand };
}
