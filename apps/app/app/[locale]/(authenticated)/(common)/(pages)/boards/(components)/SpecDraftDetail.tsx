"use client";

import { Badge } from "@repo/design-system/components/ui/badge";
import { Button } from "@repo/design-system/components/ui/button";
import { Card } from "@repo/design-system/components/ui/card";
import { Skeleton } from "@repo/design-system/components/ui/skeleton";
import { cn } from "@repo/design-system/lib/utils";
import { getDictionary } from "@repo/internationalization/client";
import {
    canPrioritizeCards,
    canTriggerStages,
    cardRunActions,
    draftStatus,
    SPEC_STAGE_KEY,
} from "@repo/kanban-contract";
import type { BoardViewDTO, CardDTO } from "@repo/sdk/src/types";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import { useQueryClient } from "@tanstack/react-query";
import { GitBranch } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { LoadErrorState } from "@/shared/components/ui/LoadErrorState";
import { useMyAccount } from "@/shared/hooks/useMyAccount";
import { useFormatDisplayDateTime } from "@/shared/lib/formatDisplayDateTime";
import { queryKeys } from "@/shared/lib/queryKeys";
import { useFindCardSpecBySlug } from "../(hooks)/useFindCardSpecBySlug";
import { useListCardEvents } from "../(hooks)/useListCardEvents";
import { useSpecDraftCrud } from "../(hooks)/useSpecDraftCrud";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { CardContentTabs } from "./CardContentTabs";
import { type CardRunCommand, CardRunControls } from "./CardRunControls";
import { draftStatusBadge } from "./draftCardStatus";
import { FollowupOrigin } from "./FollowupOrigin";
import { ApproveSpecButton, DiscardDraftButton } from "./SpecDraftActions";
import { SpecMarkdown } from "./SpecMarkdown";
import { SplitOrigin } from "./SplitOrigin";
import { SplitPartsPanel } from "./SplitPartsPanel";
import { TurnActorIcon } from "./TurnActorIcon";
import { draftTurnActor } from "./turnActor";

type SpecDraftDetailProps = {
    board: BoardViewDTO;
    card: CardDTO;
    boardsDictionary: BoardsDictionary;
    /** Pending questions of the card, rendered by the page above the tabs. */
    questions: ReactNode;
    /** Timeline of the card, rendered by the page. */
    activity?: ReactNode;
    /** Detail opened in the overlay: the activity always flows below the tabs. */
    embedded?: boolean;
    onRunCommand: (card: CardDTO, command: CardRunCommand) => void;
    onDiscarded: () => void;
    /** The person asked for the drafts of a split; this layout is gone once they exist. */
    onSplit?: () => void;
};

/** The agent pushes a new draft at the end of each round, which is when the card changes. */
function useRefetchDraftWhenCardChanges(boardId: string, card: CardDTO) {
    const queryClient = useQueryClient();
    const seenVersion = useRef(card.updatedAt);
    useEffect(() => {
        if (seenVersion.current === card.updatedAt) {
            return;
        }
        seenVersion.current = card.updatedAt;
        queryClient.invalidateQueries({
            queryKey: queryKeys.boards.cardSpec(boardId, card.slug),
        });
    }, [boardId, card.slug, card.updatedAt, queryClient]);
}

function DraftSpecPanel({
    board,
    card,
    boardsDictionary,
    actions,
}: {
    board: BoardViewDTO;
    card: CardDTO;
    boardsDictionary: BoardsDictionary;
    actions: ReactNode;
}) {
    const { locale } = getDictionary();
    const detailCopy = boardsDictionary.drafts.detail;
    const {
        data: spec,
        isLoading,
        error,
    } = useFindCardSpecBySlug(board.id, card.slug);
    useRefetchDraftWhenCardChanges(board.id, card);

    let body: ReactNode;
    if (isLoading) {
        body = (
            <div className="flex flex-col gap-2.5">
                <Skeleton className="h-6 w-1/2" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-5/6" />
                <Skeleton className="h-4 w-2/3" />
            </div>
        );
    } else if (error) {
        body = (
            <LoadErrorState
                message={handleClientError(new FormattedError(error, locale))}
            />
        );
    } else if (spec?.content == null) {
        body = (
            <EmptyState
                description={fillMessage(detailCopy.draftMissing, {
                    branch: card.branch ?? "",
                })}
            />
        );
    } else {
        body = (
            <SpecMarkdown
                content={spec.content}
                links={{
                    owner: board.repository.owner,
                    name: board.repository.name,
                    ref: spec.ref,
                    documentPath: spec.path,
                }}
            />
        );
    }

    return (
        <Card className="gap-5 p-4 sm:p-5">
            <div className="flex flex-col gap-0.5">
                <h2 className="font-semibold text-sm tracking-tight">
                    {detailCopy.draftTitle}
                </h2>
                <span
                    className="break-all font-mono text-muted-foreground text-xs"
                    translate="no"
                >
                    {card.spec.path}
                </span>
            </div>
            {body}
            {actions}
        </Card>
    );
}

/**
 * The page of a card in Drafts: questions and the tabs (draft, request, artifacts) in the
 * main column, the conversation beside them, with approve and discard.
 */
export function SpecDraftDetail({
    board,
    card,
    boardsDictionary,
    questions,
    activity,
    embedded = false,
    onRunCommand,
    onDiscarded,
    onSplit,
}: SpecDraftDetailProps) {
    const formatDateTime = useFormatDisplayDateTime();
    const detailCopy = boardsDictionary.drafts.detail;
    const role = board.access.effectiveRole;
    const canTrigger = canTriggerStages(role);
    const canDecide = canPrioritizeCards(role);
    const {
        approveSpecMutation,
        discardDraftMutation,
        createSplitDraftsMutation,
    } = useSpecDraftCrud(board.id);
    const { data: events } = useListCardEvents(board.id, card.slug);
    const { data: account } = useMyAccount();
    const rounds = events.filter(
        (event) =>
            event.type === "question" && event.stageKey === SPEC_STAGE_KEY
    ).length;
    const status = draftStatus(card);
    const badge = draftStatusBadge(status, boardsDictionary);
    const { revise: canRevise } = cardRunActions(card, {
        canTrigger,
        executorAvailable: board.executor !== null,
    });

    return (
        <div className="flex w-full min-w-0 flex-col gap-6">
            <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-col gap-1.5">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm">
                            <Badge dot variant={badge.variant}>
                                <TurnActorIcon actor={draftTurnActor(status)} />
                                {badge.label}
                            </Badge>
                            <span className="text-muted-foreground">
                                {detailCopy.inDrafts}
                                {rounds > 0
                                    ? ` · ${fillMessage(detailCopy.round, { round: rounds })}`
                                    : null}
                            </span>
                            {card.branch ? (
                                <span className="inline-flex min-w-0 items-center gap-1 text-muted-foreground">
                                    <GitBranch
                                        aria-hidden
                                        className="size-3.5 shrink-0"
                                    />
                                    <span
                                        className="break-all font-mono text-xs"
                                        translate="no"
                                    >
                                        {card.branch}
                                    </span>
                                </span>
                            ) : null}
                        </div>
                        {card.request ? (
                            <span className="text-muted-foreground text-xs">
                                {fillMessage(detailCopy.requestedBy, {
                                    login: card.request.requestedBy.login,
                                    date: formatDateTime(
                                        card.request.requestedAt
                                    ),
                                })}
                            </span>
                        ) : null}
                        {card.request?.followup ? (
                            <FollowupOrigin
                                boardId={board.id}
                                boardsDictionary={boardsDictionary}
                                followup={card.request.followup}
                            />
                        ) : null}
                        {card.request?.split ? (
                            <SplitOrigin
                                boardId={board.id}
                                boardsDictionary={boardsDictionary}
                                split={card.request.split}
                            />
                        ) : null}
                    </div>
                    {canDecide ? (
                        <DiscardDraftButton
                            boardsDictionary={boardsDictionary}
                            card={card}
                            isPending={discardDraftMutation.isPending}
                            onDiscard={async (target) => {
                                await discardDraftMutation.mutateAsync(target);
                                onDiscarded();
                            }}
                        />
                    ) : null}
                </div>
                <div className="not-has-[button,p,span]:hidden">
                    <CardRunControls
                        board={board}
                        boardsDictionary={boardsDictionary}
                        canTrigger={canTrigger}
                        card={card}
                        currentUserId={account?.id}
                        onCommand={onRunCommand}
                        showOrphan={false}
                        showState={false}
                    />
                </div>
            </div>
            <div
                className={cn(
                    "grid min-w-0 grid-cols-1 gap-6",
                    !embedded &&
                        "lg:grid-cols-[minmax(0,1fr)_minmax(0,24rem)] lg:items-start"
                )}
            >
                <div className="flex min-w-0 flex-col gap-6">
                    {questions}
                    <CardContentTabs
                        board={board}
                        boardsDictionary={boardsDictionary}
                        card={card}
                        task={
                            status === "split" && card.split ? (
                                <SplitPartsPanel
                                    boardsDictionary={boardsDictionary}
                                    canCreate={canTrigger}
                                    isCreating={
                                        createSplitDraftsMutation.isPending
                                    }
                                    key={card.split.runId}
                                    onCreate={(slugs) => {
                                        onSplit?.();
                                        createSplitDraftsMutation.mutate({
                                            card,
                                            slugs,
                                        });
                                    }}
                                    split={card.split}
                                />
                            ) : (
                                <DraftSpecPanel
                                    actions={
                                        canDecide || canRevise ? (
                                            <div className="@container">
                                                <div className="flex @md:flex-row flex-col @md:items-start gap-2">
                                                    {canDecide ? (
                                                        <div className="min-w-0 @md:flex-1">
                                                            <ApproveSpecButton
                                                                boardsDictionary={
                                                                    boardsDictionary
                                                                }
                                                                card={card}
                                                                isPending={
                                                                    approveSpecMutation.isPending
                                                                }
                                                                onApprove={(
                                                                    target
                                                                ) =>
                                                                    approveSpecMutation.mutate(
                                                                        target
                                                                    )
                                                                }
                                                            />
                                                        </div>
                                                    ) : null}
                                                    {canRevise ? (
                                                        <Button
                                                            onClick={() =>
                                                                onRunCommand(
                                                                    card,
                                                                    "revise"
                                                                )
                                                            }
                                                            type="button"
                                                            variant="outline"
                                                        >
                                                            {detailCopy.revise}
                                                        </Button>
                                                    ) : null}
                                                </div>
                                            </div>
                                        ) : null
                                    }
                                    board={board}
                                    boardsDictionary={boardsDictionary}
                                    card={card}
                                />
                            )
                        }
                    />
                </div>
                {activity ? <div className="min-w-0">{activity}</div> : null}
            </div>
        </div>
    );
}
