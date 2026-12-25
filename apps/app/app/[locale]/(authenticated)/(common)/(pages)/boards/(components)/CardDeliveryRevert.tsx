"use client";

import {
    Alert,
    AlertDescription,
    AlertTitle,
} from "@repo/design-system/components/ui/alert";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@repo/design-system/components/ui/alert-dialog";
import { Badge } from "@repo/design-system/components/ui/badge";
import { Card } from "@repo/design-system/components/ui/card";
import { cn } from "@repo/design-system/lib/utils";
import { getDictionary } from "@repo/internationalization/client";
import {
    canTriggerStages,
    deliveryRevertStatus,
    findPullRequestStage,
    pullRequestActionRefusal,
    pullRequestRequiresChecks,
} from "@repo/kanban-contract";
import type {
    BoardViewDTO,
    CardDTO,
    CardPullRequestDTO,
} from "@repo/sdk/src/types";
import { useState } from "react";
import { useFormatDisplayDateTime } from "@/shared/lib/formatDisplayDateTime";
import { useBoardCardCrud } from "../(hooks)/useBoardCardCrud";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import {
    ActionButton,
    MERGEABILITY_TONE,
    mergeabilityText,
    PullRequestDetails,
    PullRequestSync,
} from "./CardPullRequest";

type CardDeliveryRevertProps = {
    board: BoardViewDTO;
    card: CardDTO;
    boardsDictionary: BoardsDictionary;
};

function RevertMerge({
    board,
    card,
    pullRequest,
    boardsDictionary,
    errorText,
}: CardDeliveryRevertProps & {
    pullRequest: CardPullRequestDTO;
    errorText: (code: string) => string;
}) {
    const { mergeDeliveryRevertMutation } = useBoardCardCrud(board.id);
    const [confirming, setConfirming] = useState(false);
    const copy = boardsDictionary.cardDetail.pullRequest;
    const method =
        findPullRequestStage(board.config)?.pullRequest?.mergeMethod ?? "merge";

    return (
        <div className="flex">
            <ActionButton
                busy={mergeDeliveryRevertMutation.isPending}
                card={card}
                errorText={errorText}
                label={copy.actions.merge}
                mutation={mergeDeliveryRevertMutation}
                onClick={() => setConfirming(true)}
                pendingLabel={copy.actions.mergePending}
                refusal={pullRequestActionRefusal("merge", {
                    pullRequest,
                    activeRunId: card.activeRunId,
                    conflictCommand: undefined,
                    requireChecks: pullRequestRequiresChecks(board.config),
                })}
            />
            <AlertDialog onOpenChange={setConfirming} open={confirming}>
                <AlertDialogContent size="sm">
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {fillMessage(copy.mergeConfirm.title, {
                                number: pullRequest.number,
                            })}
                        </AlertDialogTitle>
                        <AlertDialogDescription className="break-words">
                            {fillMessage(copy.revert.mergeDescription, {
                                method: copy.mergeConfirm.method[method],
                                head: pullRequest.headRef,
                                base: pullRequest.baseRef,
                                number:
                                    card.deliveryRevert?.deliveryNumber ?? "",
                            })}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel type="button" variant="outline">
                            {copy.mergeConfirm.cancel}
                        </AlertDialogCancel>
                        <AlertDialogAction
                            onClick={() =>
                                mergeDeliveryRevertMutation.mutate(card)
                            }
                        >
                            {copy.mergeConfirm.confirm}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}

/** The revert of the card's delivery: who asked, its pull request, or why it did not open. */
export function CardDeliveryRevert({
    board,
    card,
    boardsDictionary,
}: CardDeliveryRevertProps) {
    const { dictionary } = getDictionary();
    const formatDateTime = useFormatDisplayDateTime();
    const { syncDeliveryRevertMutation } = useBoardCardCrud(board.id);
    const status = deliveryRevertStatus(card);
    const revert = card.deliveryRevert;
    const delivery = card.pullRequest;
    if (status === "none" || !revert || delivery === null) {
        return null;
    }
    const copy = boardsDictionary.cardDetail.pullRequest;
    const revertCopy = copy.revert;
    const utilsCopy = dictionary.packages.utils;
    const errorText = (code: string) =>
        (utilsCopy.apiErrors as Record<string, string>)[code] ??
        utilsCopy.error.unexpected;
    const { pullRequest, error } = revert;
    const note = {
        none: null,
        requesting: revertCopy.requesting,
        stalled: revertCopy.stalled,
        failed: null,
        open: null,
        closed: revertCopy.closed,
        merged: fillMessage(revertCopy.reverted, { number: delivery.number }),
    }[status];

    return (
        <Card className="gap-4 p-4" data-testid="card-delivery-revert">
            <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-semibold text-sm tracking-tight">
                        {revertCopy.title}
                    </h2>
                    {status === "merged" ? (
                        <Badge variant="warning">
                            {boardsDictionary.board.card.reverted}
                        </Badge>
                    ) : null}
                </div>
                <p className="text-muted-foreground text-xs tabular-nums">
                    {fillMessage(revertCopy.requested, {
                        login: revert.requestedBy.login,
                        when: formatDateTime(revert.requestedAt),
                    })}
                </p>
                {revert.reason === null ? null : (
                    <p className="whitespace-pre-wrap break-words text-sm">
                        {fillMessage(revertCopy.reason, {
                            reason: revert.reason,
                        })}
                    </p>
                )}
            </div>
            {note === null ? null : (
                <output className="text-pretty text-sm">{note}</output>
            )}
            {status === "failed" && error !== null ? (
                <Alert variant="destructive">
                    <AlertTitle>{revertCopy.errorTitle}</AlertTitle>
                    <AlertDescription className="flex flex-col items-start gap-2">
                        <span>{errorText(error.code)}</span>
                        <a
                            className="underline underline-offset-2"
                            href={delivery.url}
                            rel="noreferrer noopener"
                            target="_blank"
                        >
                            {fillMessage(revertCopy.originalLink, {
                                number: delivery.number,
                            })}
                        </a>
                    </AlertDescription>
                </Alert>
            ) : null}
            {pullRequest === null ? null : (
                <PullRequestDetails
                    checksOptional={!pullRequestRequiresChecks(board.config)}
                    copy={copy}
                    pendingCommand={null}
                    pullRequest={pullRequest}
                />
            )}
            {status === "open" && pullRequest !== null ? (
                <>
                    <p
                        className={cn(
                            "text-xs",
                            MERGEABILITY_TONE[pullRequest.mergeability]
                        )}
                    >
                        {mergeabilityText(pullRequest, copy)}
                    </p>
                    {canTriggerStages(board.access.effectiveRole) ? (
                        <RevertMerge
                            board={board}
                            boardsDictionary={boardsDictionary}
                            card={card}
                            errorText={errorText}
                            pullRequest={pullRequest}
                        />
                    ) : null}
                    <p className="text-muted-foreground text-xs">
                        {revertCopy.mergeNote}
                    </p>
                    <PullRequestSync
                        card={card}
                        copy={copy}
                        mutation={syncDeliveryRevertMutation}
                    />
                </>
            ) : null}
        </Card>
    );
}
