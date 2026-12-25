"use client";

import { getDictionary } from "@repo/internationalization/client";
import { canCommentOnCards, canTriggerStages } from "@repo/kanban-contract";
import type { BoardViewDTO, CardDTO } from "@repo/sdk/src/types";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { queryKeys } from "@/shared/lib/queryKeys";
import { useCardEventCrud } from "../(hooks)/useCardEventCrud";
import { useListCardEvents } from "../(hooks)/useListCardEvents";
import { ActivityPanel } from "./ActivityPanel";
import type { BoardsDictionary } from "./boardConfigIssueMessage";
import { CardCommentForm, CardTimeline } from "./CardTimeline";
import { loadErrorMessage } from "./EmbeddedDetail";
import { liveCommentOffer } from "./liveCommentOffer";

type CardActivityPanelProps = {
    board: BoardViewDTO;
    card: CardDTO;
    boardsDictionary: BoardsDictionary;
    placement?: "aside" | "stacked" | "side";
};

/**
 * A run writes its report and questions while the card is polled, so a card that changed
 * on the server has events this page has not read yet.
 */
export function useRefetchEventsWhenCardChanges(
    boardId: string,
    card: CardDTO
) {
    const queryClient = useQueryClient();
    const seenVersion = useRef(card.updatedAt);
    useEffect(() => {
        if (seenVersion.current === card.updatedAt) {
            return;
        }
        seenVersion.current = card.updatedAt;
        queryClient.invalidateQueries({
            queryKey: queryKeys.boards.cardEvents(boardId, card.slug),
        });
        queryClient.invalidateQueries({
            queryKey: queryKeys.boards.cardRuns(boardId, card.slug),
        });
    }, [boardId, card.slug, card.updatedAt, queryClient]);
}

export function CardActivityPanel({
    board,
    card,
    boardsDictionary,
    placement = "aside",
}: CardActivityPanelProps) {
    const { locale } = getDictionary();
    const timelineCopy = boardsDictionary.cardDetail.timeline;
    const {
        data: events,
        isLoading,
        error,
    } = useListCardEvents(board.id, card.slug);
    useRefetchEventsWhenCardChanges(board.id, card);
    const {
        commentMutation,
        editCommentMutation,
        deleteCommentMutation,
        draftSuggestionMutation,
        dismissSuggestionMutation,
    } = useCardEventCrud(board.id, card.slug);
    const suggestionVariables = draftSuggestionMutation.isPending
        ? draftSuggestionMutation.variables
        : dismissSuggestionMutation.variables;
    const pendingKey =
        draftSuggestionMutation.isPending || dismissSuggestionMutation.isPending
            ? `${suggestionVariables?.eventId}-${suggestionVariables?.index}`
            : null;
    const canComment = canCommentOnCards(board.access.effectiveRole);
    const liveOffer = liveCommentOffer(card, board.access.effectiveRole);
    const liveRunId = liveOffer === "available" ? card.activeRunId : null;
    const links = {
        owner: board.repository.owner,
        name: board.repository.name,
        ref: card.branch ?? board.config.baseBranch,
        documentPath: "",
    };

    return (
        <ActivityPanel
            footer={
                canComment ? (
                    <CardCommentForm
                        boardId={board.id}
                        boardsDictionary={boardsDictionary}
                        canAttach={
                            board.storageAvailable &&
                            canTriggerStages(board.access.effectiveRole)
                        }
                        key={card.id}
                        onComment={(body) => commentMutation.mutateAsync(body)}
                        onLiveComment={
                            liveRunId
                                ? (body) =>
                                      commentMutation.mutateAsync({
                                          ...body,
                                          liveRunId,
                                      })
                                : null
                        }
                        runnerOutdated={liveOffer === "outdated"}
                    />
                ) : null
            }
            placement={placement}
            scrollKey={isLoading ? "loading" : events.length}
            title={timelineCopy.title}
        >
            <CardTimeline
                actions={{
                    canEditComments: canComment,
                    onEditComment: (eventId, markdown) =>
                        editCommentMutation.mutateAsync({ eventId, markdown }),
                    onDeleteComment: (eventId) =>
                        deleteCommentMutation.mutate(eventId),
                    suggestions: {
                        canDecide: canTriggerStages(board.access.effectiveRole),
                        pendingKey,
                        onDraft: (eventId, index) =>
                            draftSuggestionMutation.mutate({ eventId, index }),
                        onDismiss: (eventId, index) =>
                            dismissSuggestionMutation.mutate({
                                eventId,
                                index,
                            }),
                    },
                }}
                boardsDictionary={boardsDictionary}
                config={board.config}
                events={events}
                isLoading={isLoading}
                links={links}
                loadError={loadErrorMessage(error, locale)}
                pendingEventId={card.pendingAsk?.eventId ?? null}
            />
        </ActivityPanel>
    );
}
