"use client";

import { type RequestedExecutor, stageEstimateOf } from "@repo/kanban-contract";
import type { BoardViewDTO, CardDTO } from "@repo/sdk/src/types";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { apiErrorCodeOf } from "@/shared/lib/apiErrorCode";
import { useBoardCardCrud } from "../(hooks)/useBoardCardCrud";
import { useFindBoardExecutorOptions } from "../(hooks)/useFindBoardExecutorOptions";
import { useFindBoardStageEstimates } from "../(hooks)/useFindBoardStageEstimates";
import { useListBoardCycles } from "../(hooks)/useListBoardCycles";
import { useBoardAnnouncerStore } from "../(stores)/boardAnnouncerStore";
import { useStageRunDialogStore } from "../(stores)/stageRunDialogStore";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { restoreRunDialogFocus } from "./runDialogFocus";
import { StopRunDialog } from "./StopRunDialog";
import { stageColumnName } from "./stageColumnName";
import { type TriggerRequest, TriggerStageDialog } from "./TriggerStageDialog";

type StageRunDialogsProps = {
    boardId: string;
    board: BoardViewDTO | undefined;
    cards: readonly CardDTO[];
    boardsDictionary: BoardsDictionary;
};

const hosts: symbol[] = [];
const hostListeners = new Set<() => void>();

function notifyHosts() {
    for (const listener of hostListeners) {
        listener();
    }
}

function subscribeHosts(listener: () => void) {
    hostListeners.add(listener);
    return () => {
        hostListeners.delete(listener);
    };
}

/**
 * The dialogs read one shared store, so a card detail opened over the board would draw them
 * twice. Only the instance mounted last (the one on top) draws them.
 */
function useIsTopHost(): boolean {
    const hostRef = useRef<symbol | null>(null);
    if (hostRef.current === null) {
        hostRef.current = Symbol("stage-run-dialogs");
    }
    const host = hostRef.current;
    useEffect(() => {
        hosts.push(host);
        notifyHosts();
        return () => {
            hosts.splice(hosts.indexOf(host), 1);
            notifyHosts();
        };
    }, [host]);
    return useSyncExternalStore(
        subscribeHosts,
        () => hosts.at(-1) === host,
        () => false
    );
}

/**
 * Every stage run starts and stops through a confirmation. The board and the card detail
 * share these dialogs, so a drag, "run again", "approve" and "stop" read the same anywhere.
 * They live as long as the screen, so leaving it clears the dialog and the announcement
 * instead of carrying them to the next board.
 */
export function StageRunDialogs({
    boardId,
    board,
    cards,
    boardsDictionary,
}: StageRunDialogsProps) {
    const { triggerMutation, stopMutation } = useBoardCardCrud(boardId);
    const { data: cycles } = useListBoardCycles(boardId);
    const trigger = useStageRunDialogStore((state) => state.trigger);
    const stopCard = useStageRunDialogStore((state) => state.stopCard);
    const storeClose = useStageRunDialogStore((state) => state.close);
    const [requestedExecutor, setRequestedExecutor] =
        useState<RequestedExecutor>("auto");
    const {
        data: executorOptions,
        isLoading: isLoadingExecutorOptions,
        refetch: refetchExecutorOptions,
    } = useFindBoardExecutorOptions(boardId, { enabled: trigger !== null });
    const { data: stageEstimates } = useFindBoardStageEstimates(boardId, {
        enabled: trigger !== null,
    });
    const close = () => {
        setRequestedExecutor("auto");
        storeClose();
    };
    const announce = useBoardAnnouncerStore((state) => state.announce);
    const cardCopy = boardsDictionary.board.card;
    const isTopHost = useIsTopHost();

    useEffect(
        () => () => {
            useStageRunDialogStore.getState().reset();
            useBoardAnnouncerStore.getState().reset();
        },
        []
    );

    if (!(board && isTopHost)) {
        return null;
    }

    const onCloseAutoFocus = (event: Event) => {
        const opener = useStageRunDialogStore.getState().takeOpener();
        if (opener === null) {
            return;
        }
        event.preventDefault();
        requestAnimationFrame(() =>
            restoreRunDialogFocus(opener.cardId, opener.element)
        );
    };

    const columnOf = (stageKey: string | null) =>
        stageColumnName(board.config, stageKey, boardsDictionary) ?? "";

    const confirmTrigger = (
        request: TriggerRequest,
        chosen: RequestedExecutor
    ) =>
        triggerMutation.mutate(
            {
                card: request.card,
                stageKey: request.stageKey,
                feedback: request.feedback,
                feedbackAttachments: request.feedbackAttachments,
                requestedExecutor: chosen,
                model: request.model,
                effort: request.effort,
            },
            {
                onSuccess: (result) => {
                    close();
                    announce(
                        fillMessage(
                            result.run.status === "queued"
                                ? cardCopy.queued
                                : cardCopy.triggered,
                            {
                                title: request.card.title,
                                column: columnOf(request.stageKey),
                            }
                        )
                    );
                },
                onError: (error) => {
                    if (
                        apiErrorCodeOf(error) ===
                        "RUN_EXECUTOR_CHOICE_UNAVAILABLE"
                    ) {
                        setRequestedExecutor("auto");
                        refetchExecutorOptions();
                    }
                },
            }
        );

    const confirmStop = (card: CardDTO) =>
        stopMutation.mutate(card, {
            onSettled: close,
            onSuccess: () =>
                announce(fillMessage(cardCopy.stopped, { title: card.title })),
        });

    return (
        <>
            <TriggerStageDialog
                board={board}
                boardsDictionary={boardsDictionary}
                cards={cards}
                cycles={cycles}
                estimate={
                    trigger === null
                        ? null
                        : stageEstimateOf(stageEstimates, trigger.stageKey)
                }
                executorOptions={
                    trigger === null
                        ? undefined
                        : executorOptions?.stages[trigger.stageKey]
                }
                isLoadingExecutorOptions={
                    trigger !== null && isLoadingExecutorOptions
                }
                isPending={triggerMutation.isPending}
                onCancel={close}
                onCloseAutoFocus={onCloseAutoFocus}
                onConfirm={confirmTrigger}
                onRequestedExecutorChange={setRequestedExecutor}
                request={trigger}
                requestedExecutor={requestedExecutor}
            />
            <StopRunDialog
                boardsDictionary={boardsDictionary}
                card={stopCard}
                column={columnOf(stopCard?.stageKey ?? null)}
                isPending={stopMutation.isPending}
                onCancel={close}
                onCloseAutoFocus={onCloseAutoFocus}
                onConfirm={confirmStop}
            />
        </>
    );
}
