import useAlert from "@repo/design-system/hooks/useAlert";
import { getDictionary } from "@repo/internationalization/client";
import type { AttachmentLink } from "@repo/kanban-contract";
import {
    type CardReopenTarget,
    type RequestedExecutor,
    type RunModelChoice,
    SPEC_STAGE_KEY,
} from "@repo/kanban-contract";
import type {
    BoardViewDTO,
    CardDTO,
    MoveCardRequest,
} from "@repo/sdk/src/types";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/shared/lib/client";
import { queryKeys } from "@/shared/lib/queryKeys";
import { fillMessage } from "../(components)/boardConfigIssueMessage";
import { discardInOrder } from "../(components)/discardCards";

export type MoveCardInput = { card: CardDTO; target: MoveCardRequest };
export type TriggerCardInput = {
    card: CardDTO;
    stageKey: string;
    feedback?: string;
    feedbackAttachments?: AttachmentLink[];
    requestedExecutor?: RequestedExecutor;
    model?: RunModelChoice["model"];
    effort?: RunModelChoice["effort"];
};

export type DiscardCardInput = { card: CardDTO; reason: string };
export type DiscardManyInput = { cards: CardDTO[]; reason: string };
export type MarkInfraPendingInput = {
    slug: string;
    eventId: string;
    index: number;
    done: boolean;
};
export type ReopenCardInput = { card: CardDTO; target: CardReopenTarget };
export type StartOnReleaseToggle = { card: CardDTO; enabled: boolean };

type Snapshot = { previous: CardDTO[] | undefined };

const nextTasksOrder = (cards: CardDTO[]) =>
    cards.reduce((max, card) => Math.max(max, card.order), -1) + 1;

const placeCard = (
    cards: CardDTO[],
    { card, target }: MoveCardInput
): CardDTO[] =>
    cards.map((current) =>
        current.id === card.id
            ? {
                  ...current,
                  lane: target.lane,
                  stageKey: null,
                  state: "idle" as const,
                  order:
                      target.lane === "tasks" && current.lane !== "tasks"
                          ? nextTasksOrder(cards)
                          : current.order,
              }
            : current
    );

const reorderCards = (cards: CardDTO[], slugs: string[]): CardDTO[] => {
    const positions = new Map(slugs.map((slug, index) => [slug, index]));
    return cards.map((card) => {
        const order = positions.get(card.slug);
        return order === undefined ? card : { ...card, order };
    });
};

/**
 * Reorder and move update the board at once and put it back when the API refuses. The
 * list is then read again, since a refusal like CARD_ORDER_STALE means the server holds
 * a board the screen has not seen.
 */
export const useBoardCardCrud = (boardId: string) => {
    const { successAlert, errorAlert } = useAlert();
    const { dictionary, locale } = getDictionary();
    const queryClient = useQueryClient();
    const boardCopy = dictionary.apps.app.pages.common.boards.board;
    const infraPendingCopy =
        dictionary.apps.app.pages.common.boards.cardDetail.infraPending;
    const cardsKey = queryKeys.boards.cards(boardId);

    const showError = (error: unknown) =>
        errorAlert(handleClientError(new FormattedError(error, locale)));

    const applyOptimistic = async (
        update: (cards: CardDTO[]) => CardDTO[]
    ): Promise<Snapshot> => {
        await queryClient.cancelQueries({ queryKey: cardsKey });
        const previous = queryClient.getQueryData<CardDTO[]>(cardsKey);
        if (previous) {
            queryClient.setQueryData<CardDTO[]>(cardsKey, update(previous));
        }
        return { previous };
    };

    const rollback = async (error: unknown, snapshot: Snapshot | undefined) => {
        if (snapshot?.previous) {
            queryClient.setQueryData(cardsKey, snapshot.previous);
        }
        showError(error);
        await queryClient.invalidateQueries({ queryKey: cardsKey });
    };

    const syncMutation = useMutation({
        mutationFn: () => apiClient.boardCard.sync(boardId),
        onSuccess: async (result) => {
            queryClient.setQueryData(cardsKey, result.cards);
            queryClient.setQueryData<BoardViewDTO>(
                queryKeys.boards.detail(boardId),
                (board) =>
                    board
                        ? { ...board, backlogSync: result.backlogSync }
                        : board
            );
            const { suspectTotal } = result.backlogSync;
            const summary = {
                created: result.created,
                updated: result.updated,
                orphaned: result.orphaned,
            };
            const summaryTemplate =
                suspectTotal === 1
                    ? boardCopy.syncSummaryWithOneSuspect
                    : boardCopy.syncSummaryWithSuspects;
            successAlert(
                suspectTotal > 0
                    ? fillMessage(summaryTemplate, {
                          ...summary,
                          suspects: suspectTotal,
                      })
                    : fillMessage(boardCopy.syncSummary, summary)
            );
            await Promise.all([
                queryClient.invalidateQueries({
                    queryKey: queryKeys.boards.detail(boardId),
                }),
                queryClient.invalidateQueries({
                    queryKey: queryKeys.boards.backlogAudit(boardId),
                }),
            ]);
        },
        onError: showError,
    });

    const reorderMutation = useMutation({
        mutationFn: (slugs: string[]) =>
            apiClient.boardCard.reorder(boardId, { slugs }),
        onMutate: (slugs) =>
            applyOptimistic((cards) => reorderCards(cards, slugs)),
        onSuccess: (cards) => {
            queryClient.setQueryData(cardsKey, cards);
        },
        onError: (error, _slugs, snapshot) => rollback(error, snapshot),
    });

    const moveMutation = useMutation({
        mutationFn: ({ card, target }: MoveCardInput) =>
            apiClient.boardCard.move(boardId, card.slug, target),
        onMutate: (input) =>
            applyOptimistic((cards) => placeCard(cards, input)),
        onSuccess: (moved) => {
            queryClient.setQueryData<CardDTO[]>(cardsKey, (cards) =>
                cards?.map((card) => (card.id === moved.id ? moved : card))
            );
            queryClient.setQueryData(
                queryKeys.boards.card(boardId, moved.slug),
                moved
            );
        },
        onError: (error, _input, snapshot) => rollback(error, snapshot),
    });

    const storeCard = (card: CardDTO) => {
        queryClient.setQueryData<CardDTO[]>(cardsKey, (cards) =>
            cards?.map((current) => (current.id === card.id ? card : current))
        );
        queryClient.setQueryData(
            queryKeys.boards.card(boardId, card.slug),
            card
        );
    };

    // A run writes on the timeline as it goes, so the card's events are read again.
    const refreshEvents = (card: CardDTO) =>
        queryClient.invalidateQueries({
            queryKey: queryKeys.boards.cardEvents(boardId, card.slug),
        });

    const triggerMutation = useMutation({
        mutationFn: ({
            card,
            stageKey,
            feedback,
            feedbackAttachments,
            requestedExecutor,
            model,
            effort,
        }: TriggerCardInput) =>
            apiClient.boardCard.trigger(boardId, card.slug, {
                stageKey,
                ...(feedback ? { feedback } : {}),
                ...(feedbackAttachments ? { feedbackAttachments } : {}),
                requestedExecutor,
                ...(model ? { model } : {}),
                ...(effort ? { effort } : {}),
            }),
        onMutate: ({ card, stageKey }) =>
            applyOptimistic((cards) =>
                cards.map((current) =>
                    current.id === card.id
                        ? {
                              ...current,
                              lane:
                                  stageKey === SPEC_STAGE_KEY
                                      ? ("drafts" as const)
                                      : ("stage" as const),
                              stageKey,
                              state: "queued" as const,
                          }
                        : current
                )
            ),
        onSuccess: async (result) => {
            storeCard(result.card);
            await refreshEvents(result.card);
        },
        onError: (error, _input, snapshot) => rollback(error, snapshot),
    });

    const stopMutation = useMutation({
        mutationFn: (card: CardDTO) =>
            apiClient.boardCard.stop(boardId, card.slug),
        onSuccess: async (card) => {
            storeCard(card);
            await refreshEvents(card);
        },
        onError: async (error) => {
            showError(error);
            await queryClient.invalidateQueries({ queryKey: cardsKey });
        },
    });

    // Both write on the timeline and may start the record stage, so the events are read again.
    const discardMutation = useMutation({
        mutationFn: ({ card, reason }: DiscardCardInput) =>
            apiClient.boardCard.discard(boardId, card.slug, { reason }),
        onSuccess: async (card) => {
            storeCard(card);
            await refreshEvents(card);
        },
        onError: async (error) => {
            showError(error);
            await queryClient.invalidateQueries({ queryKey: cardsKey });
        },
    });

    const discardManyMutation = useMutation({
        mutationFn: async ({ cards, reason }: DiscardManyInput) => {
            const { stored, outcome } = await discardInOrder(
                cards,
                (card) =>
                    apiClient.boardCard.discard(boardId, card.slug, { reason }),
                (error) => handleClientError(new FormattedError(error, locale))
            );
            for (const card of stored) {
                storeCard(card);
            }
            await Promise.all(stored.map(refreshEvents));
            return outcome;
        },
        onSuccess: async (outcome) => {
            if (outcome.refused.length > 0) {
                await queryClient.invalidateQueries({ queryKey: cardsKey });
            }
        },
        onError: showError,
    });

    const reopenMutation = useMutation({
        mutationFn: ({ card, target }: ReopenCardInput) =>
            apiClient.boardCard.reopen(boardId, card.slug, { target }),
        onSuccess: async (card) => {
            storeCard(card);
            await refreshEvents(card);
        },
        onError: async (error) => {
            showError(error);
            await queryClient.invalidateQueries({ queryKey: cardsKey });
        },
    });

    const startOnReleaseMutation = useMutation({
        mutationFn: ({ card, enabled }: StartOnReleaseToggle) =>
            apiClient.boardCard.setStartOnRelease(boardId, card.slug, {
                enabled,
            }),
        onSuccess: (card) => storeCard(card),
        onError: async (error, { card }) => {
            showError(error);
            await Promise.all([
                queryClient.invalidateQueries({
                    queryKey: queryKeys.boards.card(boardId, card.slug),
                }),
                queryClient.invalidateQueries({ queryKey: cardsKey }),
            ]);
        },
    });

    const markInfraPendingMutation = useMutation({
        mutationFn: ({ slug, ...body }: MarkInfraPendingInput) =>
            apiClient.boardCard.markInfraPending(boardId, slug, body),
        onSuccess: async (_event, { slug, done }) => {
            successAlert(
                done
                    ? infraPendingCopy.markedToast
                    : infraPendingCopy.reopenedToast
            );
            await Promise.all([
                queryClient.invalidateQueries({
                    queryKey: queryKeys.boards.cardEvents(boardId, slug),
                }),
                queryClient.invalidateQueries({
                    queryKey: queryKeys.boards.cycles(boardId),
                }),
            ]);
        },
        onError: async (error, { slug }) => {
            showError(error);
            await queryClient.invalidateQueries({
                queryKey: queryKeys.boards.cardEvents(boardId, slug),
            });
        },
    });

    const runNowMutation = useMutation({
        mutationFn: (card: CardDTO) =>
            apiClient.boardCard.runNow(boardId, card.slug),
        onSuccess: async (card) => {
            storeCard(card);
            await refreshEvents(card);
        },
        onError: async (error) => {
            showError(error);
            await queryClient.invalidateQueries({ queryKey: cardsKey });
        },
    });

    const continueMutation = useMutation({
        mutationFn: (card: CardDTO) =>
            apiClient.boardCard.continueStage(boardId, card.slug),
        onSuccess: async (card) => {
            storeCard(card);
            await refreshEvents(card);
        },
        onError: async (error) => {
            showError(error);
            await queryClient.invalidateQueries({ queryKey: cardsKey });
        },
    });

    // Opening the pull request writes on the timeline, so the card and its events are read again.
    const openPullRequestMutation = useMutation({
        mutationFn: (card: CardDTO) =>
            apiClient.boardCard.openPullRequest(boardId, card.slug),
        onSuccess: (card) => storeCard(card),
        onError: showError,
        onSettled: async (_result, _error, card) => {
            await Promise.all([
                queryClient.invalidateQueries({
                    queryKey: queryKeys.boards.card(boardId, card.slug),
                }),
                queryClient.invalidateQueries({ queryKey: cardsKey }),
                refreshEvents(card),
            ]);
        },
    });

    // Each action writes on the timeline and may move the card, so card, list and events are read again.
    const cardOptions = <Variables,>(
        call: (variables: Variables) => Promise<CardDTO>,
        cardOf: (variables: Variables) => CardDTO
    ) => ({
        mutationFn: call,
        onSuccess: (card: CardDTO) => storeCard(card),
        onError: showError,
        onSettled: async (
            _result: CardDTO | undefined,
            _error: unknown,
            variables: Variables
        ) => {
            const card = cardOf(variables);
            await Promise.all([
                queryClient.invalidateQueries({
                    queryKey: queryKeys.boards.card(boardId, card.slug),
                }),
                queryClient.invalidateQueries({ queryKey: cardsKey }),
                refreshEvents(card),
            ]);
        },
    });
    const pullRequestOptions = (call: (card: CardDTO) => Promise<CardDTO>) =>
        cardOptions(call, (card: CardDTO) => card);
    const expectedHead = (card: CardDTO) => ({
        expectedHeadSha: card.pullRequest?.headSha ?? "",
    });

    const syncPullRequestMutation = useMutation(
        pullRequestOptions((card) =>
            apiClient.boardCard.syncPullRequest(boardId, card.slug)
        )
    );
    const markPullRequestReadyMutation = useMutation(
        pullRequestOptions((card) =>
            apiClient.boardCard.markPullRequestReady(
                boardId,
                card.slug,
                expectedHead(card)
            )
        )
    );
    const updatePullRequestBranchMutation = useMutation(
        pullRequestOptions((card) =>
            apiClient.boardCard.updatePullRequestBranch(
                boardId,
                card.slug,
                expectedHead(card)
            )
        )
    );
    const mergePullRequestMutation = useMutation(
        pullRequestOptions((card) =>
            apiClient.boardCard.mergePullRequest(
                boardId,
                card.slug,
                expectedHead(card)
            )
        )
    );
    const resolvePullRequestConflictsMutation = useMutation(
        pullRequestOptions((card) =>
            apiClient.boardCard.resolvePullRequestConflicts(
                boardId,
                card.slug,
                expectedHead(card)
            )
        )
    );

    const revertDeliveryMutation = useMutation(
        cardOptions(
            ({ card, reason }: { card: CardDTO; reason: string }) =>
                apiClient.boardCard.revertDelivery(boardId, card.slug, {
                    reason,
                }),
            ({ card }) => card
        )
    );
    const mergeDeliveryRevertMutation = useMutation(
        pullRequestOptions((card) =>
            apiClient.boardCard.mergeDeliveryRevert(boardId, card.slug, {
                expectedHeadSha:
                    card.deliveryRevert?.pullRequest?.headSha ?? "",
            })
        )
    );
    const syncDeliveryRevertMutation = useMutation(
        pullRequestOptions((card) =>
            apiClient.boardCard.syncDeliveryRevert(boardId, card.slug)
        )
    );

    return {
        revertDeliveryMutation,
        mergeDeliveryRevertMutation,
        syncDeliveryRevertMutation,
        syncMutation,
        openPullRequestMutation,
        syncPullRequestMutation,
        markPullRequestReadyMutation,
        updatePullRequestBranchMutation,
        mergePullRequestMutation,
        resolvePullRequestConflictsMutation,
        reorderMutation,
        moveMutation,
        triggerMutation,
        stopMutation,
        discardMutation,
        discardManyMutation,
        reopenMutation,
        runNowMutation,
        continueMutation,
        markInfraPendingMutation,
        startOnReleaseMutation,
    };
};
