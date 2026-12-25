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
import { Button } from "@repo/design-system/components/ui/button";
import { Card } from "@repo/design-system/components/ui/card";
import { cn } from "@repo/design-system/lib/utils";
import { getDictionary } from "@repo/internationalization/client";
import {
    canTriggerStages,
    checkLinkHost,
    findPullRequestStage,
    headChecks,
    isDiscarding,
    type PullRequestAction,
    type PullRequestMergeability,
    previewSummary,
    pullRequestActionRefusal,
    pullRequestRequiresChecks,
} from "@repo/kanban-contract";
import type {
    BoardViewDTO,
    CardDTO,
    CardPullRequestDTO,
} from "@repo/sdk/src/types";
import { ExternalLinkIcon } from "lucide-react";
import { useState } from "react";
import { useFormatDisplayDateTime } from "@/shared/lib/formatDisplayDateTime";
import { useBoardCardCrud } from "../(hooks)/useBoardCardCrud";
import { useFindCardBranchChanges } from "../(hooks)/useFindCardBranchChanges";
import { useListCardEvents } from "../(hooks)/useListCardEvents";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { CardBaseChecksFailure } from "./CardBaseChecksFailure";
import { InfraPendingList } from "./InfraPendingList";
import { type InfraPendingItem, infraPendingOf } from "./infraPendingOf";
import { RevertDeliveryButton } from "./RevertDeliveryButton";
import { SensitiveChangesNotice } from "./SensitiveChangesNotice";
import { stageColumnName } from "./stageColumnName";

type CardPullRequestProps = {
    board: BoardViewDTO;
    card: CardDTO;
    boardsDictionary: BoardsDictionary;
};

type PullRequestCopy = BoardsDictionary["cardDetail"]["pullRequest"];

const STATE_VARIANT = {
    open: "success",
    merged: "info",
    closed: "neutral",
} as const;

const CONCLUSION_DOT: Record<string, string> = {
    success: "bg-success",
    failure: "bg-destructive",
    timed_out: "bg-destructive",
    startup_failure: "bg-destructive",
    action_required: "bg-warning",
    cancelled: "bg-warning",
    stale: "bg-warning",
};

const SUMMARY_TONE = {
    pending: "text-muted-foreground",
    success: "text-success",
    failure: "text-destructive",
} as const;

const REVIEW_TONE = {
    approved: "text-success",
    changes_requested: "text-warning",
    commented: "text-muted-foreground",
} as const;

export const MERGEABILITY_TONE: Record<PullRequestMergeability, string> = {
    clean: "text-success",
    behind: "text-warning",
    conflict: "text-destructive",
    blocked: "text-warning",
    unknown: "text-muted-foreground",
};

const PREVIEW_DOT = {
    pending: "bg-muted-foreground motion-safe:animate-pulse",
    success: "bg-success",
    failure: "bg-destructive",
} as const;

const SUBHEADING_CLASS =
    "flex flex-wrap items-baseline justify-between gap-x-2 font-medium text-muted-foreground text-xs";

function conclusionText(conclusion: string, copy: PullRequestCopy): string {
    const known = copy.checks.conclusion as Record<string, string>;
    return (
        known[conclusion] ??
        fillMessage(copy.checks.conclusion.other, { conclusion })
    );
}

function CheckName({
    check,
    openLabel,
}: {
    check: CardPullRequestDTO["checks"][number];
    openLabel: string;
}) {
    const link = check.url ?? null;
    const host = checkLinkHost(link);
    if (link === null || host === null) {
        return <span className="min-w-0 flex-1 truncate">{check.name}</span>;
    }
    return (
        <a
            aria-label={fillMessage(openLabel, { name: check.name, host })}
            className="flex min-w-0 flex-1 items-center gap-1 rounded-xs underline-offset-2 hover:text-signal hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            href={link}
            rel="noreferrer noopener"
            target="_blank"
            title={host}
        >
            <span className="truncate">{check.name}</span>
            <ExternalLinkIcon
                aria-hidden
                className="size-3 shrink-0 text-muted-foreground"
            />
        </a>
    );
}

/** The text that stands in for the checks list, or `null` when there is a list to show. */
function emptyChecksCopy(
    pullRequest: CardPullRequestDTO,
    checksOptional: boolean,
    copy: PullRequestCopy
): string | null {
    if (
        checksOptional &&
        headChecks(pullRequest.checks, pullRequest.headSha).length === 0
    ) {
        return copy.checks.none;
    }
    return pullRequest.checks.length === 0 ? copy.checks.empty : null;
}

function PullRequestPreviews({
    pullRequest,
    copy,
}: {
    pullRequest: CardPullRequestDTO;
    copy: PullRequestCopy;
}) {
    const { previews } = pullRequest;
    if (pullRequest.state !== "open" || previews.length === 0) {
        return null;
    }
    return (
        <section className="flex flex-col gap-1.5">
            <h3 className={SUBHEADING_CLASS}>{copy.previews.title}</h3>
            <ul className="flex flex-col gap-1 text-sm">
                {previews.map((preview) => {
                    const summary = previewSummary(preview.state);
                    return (
                        <li
                            className="flex items-center gap-2"
                            key={preview.environment}
                        >
                            <span
                                aria-hidden
                                className={cn(
                                    "size-1.5 shrink-0 rounded-full",
                                    PREVIEW_DOT[summary]
                                )}
                            />
                            {preview.url === null ? (
                                <span className="min-w-0 flex-1 truncate">
                                    {preview.environment}
                                </span>
                            ) : (
                                <a
                                    className="min-w-0 flex-1 truncate underline-offset-2 hover:text-signal hover:underline"
                                    href={preview.url}
                                    rel="noopener noreferrer"
                                    target="_blank"
                                    title={fillMessage(copy.previews.open, {
                                        environment: preview.environment,
                                    })}
                                >
                                    {preview.environment}
                                </a>
                            )}
                            <span className="shrink-0 text-muted-foreground text-xs">
                                {copy.previews.state[summary]}
                            </span>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}

export function PullRequestDetails({
    pullRequest,
    copy,
    pendingCommand,
    checksOptional,
}: {
    pullRequest: CardPullRequestDTO;
    copy: PullRequestCopy;
    pendingCommand: string | null;
    checksOptional: boolean;
}) {
    const formatDateTime = useFormatDisplayDateTime();
    const openedCopy = pullRequest.openedByBoard
        ? copy.openedByBoard
        : copy.adoptedByBoard;
    const meta = [
        fillMessage(copy.branches, {
            head: pullRequest.headRef,
            base: pullRequest.baseRef,
        }),
        pullRequest.commits === null
            ? null
            : fillMessage(
                  pullRequest.commits === 1
                      ? copy.commitsOne
                      : copy.commitsOther,
                  { count: pullRequest.commits }
              ),
        fillMessage(openedCopy, {
            when: formatDateTime(pullRequest.openedAt),
        }),
    ].filter((part): part is string => part !== null);
    const closedLine =
        pullRequest.closedByLogin === null
            ? null
            : fillMessage(
                  pullRequest.state === "merged"
                      ? copy.mergedBy
                      : copy.closedBy,
                  { login: pullRequest.closedByLogin }
              );

    const emptyChecksText = emptyChecksCopy(pullRequest, checksOptional, copy);

    return (
        <>
            <div className="flex flex-col gap-1.5">
                <a
                    className="min-w-0 break-words font-medium text-sm underline-offset-2 hover:text-signal hover:underline"
                    href={pullRequest.url}
                    rel="noreferrer noopener"
                    target="_blank"
                    title={copy.openOnGithub}
                >
                    <span className="text-muted-foreground tabular-nums">
                        #{pullRequest.number}
                    </span>{" "}
                    {pullRequest.title}
                </a>
                <div className="flex flex-wrap items-center gap-1.5">
                    <Badge dot variant={STATE_VARIANT[pullRequest.state]}>
                        {copy.states[pullRequest.state]}
                    </Badge>
                    {pullRequest.draft && pullRequest.state === "open" ? (
                        <Badge variant="outline">{copy.draft}</Badge>
                    ) : null}
                </div>
                <p className="break-words text-muted-foreground text-xs tabular-nums">
                    {meta.join(" · ")}
                </p>
                {closedLine === null ? null : (
                    <p className="text-muted-foreground text-xs">
                        {closedLine}
                    </p>
                )}
                {pendingCommand === null ? null : (
                    <output className="flex items-center gap-1.5 text-signal text-xs">
                        <span
                            aria-hidden
                            className="size-1.5 shrink-0 rounded-full bg-signal motion-safe:animate-pulse"
                        />
                        {fillMessage(copy.pendingComment, {
                            command: pendingCommand,
                        })}
                    </output>
                )}
            </div>
            <PullRequestPreviews copy={copy} pullRequest={pullRequest} />
            <section className="flex flex-col gap-1.5">
                <h3 className={SUBHEADING_CLASS}>
                    {copy.checks.title}
                    {emptyChecksText === null ? (
                        <span
                            className={cn(
                                "font-normal",
                                SUMMARY_TONE[pullRequest.checksSummary]
                            )}
                        >
                            {copy.checks.summary[pullRequest.checksSummary]}
                        </span>
                    ) : null}
                </h3>
                {emptyChecksText === null ? (
                    <ul className="flex flex-col gap-1 text-sm">
                        {pullRequest.checks.map((check) => (
                            <li
                                className="flex items-center gap-2"
                                key={`${check.source ?? "suite"}:${check.app}`}
                            >
                                <span
                                    aria-hidden
                                    className={cn(
                                        "size-1.5 shrink-0 rounded-full",
                                        CONCLUSION_DOT[check.conclusion] ??
                                            "bg-muted-foreground/60"
                                    )}
                                />
                                <CheckName
                                    check={check}
                                    openLabel={copy.checks.open}
                                />
                                <span className="shrink-0 text-muted-foreground text-xs">
                                    {conclusionText(check.conclusion, copy)}
                                </span>
                            </li>
                        ))}
                    </ul>
                ) : (
                    <p className="text-muted-foreground text-sm">
                        {emptyChecksText}
                    </p>
                )}
            </section>
            <section className="flex flex-col gap-1.5">
                <h3 className={SUBHEADING_CLASS}>{copy.reviews.title}</h3>
                {pullRequest.reviews.length === 0 ? (
                    <p className="text-muted-foreground text-sm">
                        {copy.reviews.empty}
                    </p>
                ) : (
                    <ul className="flex flex-col gap-1 text-sm">
                        {pullRequest.reviews.map((review) => (
                            <li
                                className="flex items-center gap-2"
                                key={review.login}
                            >
                                <span
                                    className="min-w-0 flex-1 truncate font-mono text-xs"
                                    translate="no"
                                >
                                    @{review.login}
                                </span>
                                <span
                                    className={cn(
                                        "shrink-0 text-xs",
                                        REVIEW_TONE[review.state]
                                    )}
                                >
                                    {copy.reviews.state[review.state]}
                                </span>
                            </li>
                        ))}
                    </ul>
                )}
            </section>
        </>
    );
}

export function mergeabilityText(
    pullRequest: CardPullRequestDTO,
    copy: PullRequestCopy
): string {
    const { mergeability, baseRef, behindBy } = pullRequest;
    if (mergeability === "behind") {
        const count = behindBy ?? 0;
        return fillMessage(
            count === 1
                ? copy.mergeability.behindOne
                : copy.mergeability.behindOther,
            { base: baseRef, count }
        );
    }
    return fillMessage(copy.mergeability[mergeability], { base: baseRef });
}

type PullRequestMutation = {
    isPending: boolean;
    mutate: (card: CardDTO) => void;
};

export function ActionButton({
    label,
    pendingLabel,
    mutation,
    card,
    refusal,
    busy,
    onClick,
    errorText,
}: {
    label: string;
    pendingLabel: string;
    mutation: PullRequestMutation;
    card: CardDTO;
    refusal: string | null;
    busy: boolean;
    onClick?: () => void;
    errorText: (code: string) => string;
}) {
    return (
        <div className="flex flex-col items-start gap-1">
            <Button
                disabled={refusal !== null || busy}
                onClick={onClick ?? (() => mutation.mutate(card))}
                size="sm"
                variant="outline"
            >
                {mutation.isPending ? pendingLabel : label}
            </Button>
            {refusal === null ? null : (
                <p className="max-w-64 text-muted-foreground text-xs">
                    {errorText(refusal)}
                </p>
            )}
        </div>
    );
}

/** Repeats the card's warning at the last step; it informs and never blocks the merge. */
function MergeSensitiveChanges({
    boardId,
    card,
    boardsDictionary,
}: {
    boardId: string;
    card: CardDTO;
    boardsDictionary: BoardsDictionary;
}) {
    const { data, error, isPlaceholderData } = useFindCardBranchChanges(
        boardId,
        card
    );
    const copy = boardsDictionary.cardDetail.sensitiveChanges;
    if (data && !isPlaceholderData) {
        return (
            <SensitiveChangesNotice
                boardsDictionary={boardsDictionary}
                data={data}
                note={copy.mergeNote}
            />
        );
    }
    return (
        <output className="text-pretty text-muted-foreground text-sm">
            {error ? copy.mergeError : copy.mergeLoading}
        </output>
    );
}

function PullRequestActions({
    board,
    card,
    pullRequest,
    copy,
    errorText,
    openInfra,
    boardsDictionary,
}: {
    board: BoardViewDTO;
    card: CardDTO;
    pullRequest: CardPullRequestDTO;
    copy: PullRequestCopy;
    errorText: (code: string) => string;
    openInfra: InfraPendingItem[];
    boardsDictionary: BoardsDictionary;
}) {
    const {
        markPullRequestReadyMutation,
        updatePullRequestBranchMutation,
        mergePullRequestMutation,
        resolvePullRequestConflictsMutation,
    } = useBoardCardCrud(board.id);
    const { locale } = getDictionary();
    const askers = pullRequest.reviews
        .filter((review) => review.state === "changes_requested")
        .map((review) => `@${review.login}`);
    const [confirmingMerge, setConfirmingMerge] = useState(false);
    const stage = findPullRequestStage(board.config);
    const conflictCommand = stage?.onConflict;
    const refusal = (action: PullRequestAction) =>
        pullRequestActionRefusal(action, {
            pullRequest,
            activeRunId: card.activeRunId,
            conflictCommand,
            requireChecks: pullRequestRequiresChecks(board.config),
        });
    const busy =
        markPullRequestReadyMutation.isPending ||
        updatePullRequestBranchMutation.isPending ||
        mergePullRequestMutation.isPending ||
        resolvePullRequestConflictsMutation.isPending;
    const behind =
        pullRequest.mergeability === "behind" ||
        (pullRequest.behindBy ?? 0) > 0;
    const inConflict = pullRequest.mergeability === "conflict";
    const method = stage?.pullRequest?.mergeMethod ?? "merge";

    return (
        <div className="flex flex-wrap items-start gap-2">
            {pullRequest.draft ? (
                <ActionButton
                    busy={busy}
                    card={card}
                    errorText={errorText}
                    label={copy.actions.ready}
                    mutation={markPullRequestReadyMutation}
                    pendingLabel={copy.actions.readyPending}
                    refusal={refusal("ready")}
                />
            ) : null}
            {behind ? (
                <ActionButton
                    busy={busy}
                    card={card}
                    errorText={errorText}
                    label={fillMessage(copy.actions.updateBranch, {
                        base: pullRequest.baseRef,
                    })}
                    mutation={updatePullRequestBranchMutation}
                    pendingLabel={copy.actions.updateBranchPending}
                    refusal={refusal("update_branch")}
                />
            ) : null}
            {inConflict && conflictCommand !== undefined ? (
                <ActionButton
                    busy={busy}
                    card={card}
                    errorText={errorText}
                    label={copy.actions.resolveConflicts}
                    mutation={resolvePullRequestConflictsMutation}
                    pendingLabel={copy.actions.resolveConflictsPending}
                    refusal={refusal("resolve_conflicts")}
                />
            ) : null}
            <ActionButton
                busy={busy}
                card={card}
                errorText={errorText}
                label={copy.actions.merge}
                mutation={mergePullRequestMutation}
                onClick={() => setConfirmingMerge(true)}
                pendingLabel={copy.actions.mergePending}
                refusal={refusal("merge")}
            />
            <AlertDialog
                onOpenChange={setConfirmingMerge}
                open={confirmingMerge}
            >
                <AlertDialogContent
                    className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
                    size="sm"
                >
                    <AlertDialogHeader>
                        <AlertDialogTitle>
                            {fillMessage(copy.mergeConfirm.title, {
                                number: pullRequest.number,
                            })}
                        </AlertDialogTitle>
                        <AlertDialogDescription>
                            {fillMessage(
                                isDiscarding(card)
                                    ? copy.mergeConfirm.descriptionDiscard
                                    : copy.mergeConfirm.description,
                                {
                                    method: copy.mergeConfirm.method[method],
                                    head: pullRequest.headRef,
                                    base: pullRequest.baseRef,
                                }
                            )}
                        </AlertDialogDescription>
                        {askers.length > 0 ? (
                            <div className="flex flex-col gap-1 text-sm">
                                <p className="break-words font-medium text-warning">
                                    {fillMessage(
                                        askers.length === 1
                                            ? copy.mergeConfirm
                                                  .changesRequestedOne
                                            : copy.mergeConfirm
                                                  .changesRequestedOther,
                                        {
                                            logins: new Intl.ListFormat(
                                                locale
                                            ).format(askers),
                                        }
                                    )}
                                </p>
                                <p className="text-muted-foreground text-xs">
                                    {copy.mergeConfirm.changesRequestedNote}
                                </p>
                            </div>
                        ) : null}
                        <MergeSensitiveChanges
                            boardId={board.id}
                            boardsDictionary={boardsDictionary}
                            card={card}
                        />
                        {openInfra.length > 0 ? (
                            <div className="flex flex-col gap-2 text-sm">
                                <p className="font-medium">
                                    {fillMessage(
                                        copy.mergeConfirm.openInfraPending,
                                        { count: openInfra.length }
                                    )}
                                </p>
                                <ul className="flex max-h-60 flex-col gap-1 overflow-y-auto">
                                    {openInfra.map((item) => (
                                        <li
                                            className="whitespace-pre-wrap [overflow-wrap:anywhere]"
                                            key={`${item.eventId}-${item.index}`}
                                        >
                                            {item.text}
                                        </li>
                                    ))}
                                </ul>
                                <p className="text-muted-foreground text-xs">
                                    {copy.mergeConfirm.openInfraPendingNote}
                                </p>
                            </div>
                        ) : null}
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel type="button" variant="outline">
                            {copy.mergeConfirm.cancel}
                        </AlertDialogCancel>
                        <AlertDialogAction
                            onClick={() =>
                                mergePullRequestMutation.mutate(card)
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

export function PullRequestSync({
    card,
    copy,
    mutation,
}: {
    card: CardDTO;
    copy: PullRequestCopy;
    mutation: PullRequestMutation;
}) {
    const formatDateTime = useFormatDisplayDateTime();
    return (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <p className="text-muted-foreground text-xs tabular-nums">
                {card.pullRequestSyncedAt === null
                    ? copy.neverSynced
                    : fillMessage(copy.syncedAt, {
                          when: formatDateTime(card.pullRequestSyncedAt),
                      })}
            </p>
            <Button
                disabled={mutation.isPending}
                onClick={() => mutation.mutate(card)}
                size="sm"
                variant="ghost"
            >
                {mutation.isPending ? copy.syncing : copy.syncNow}
            </Button>
        </div>
    );
}

function OpeningFailure({
    boardId,
    card,
    code,
    canRetry,
    copy,
    errorText,
}: {
    boardId: string;
    card: CardDTO;
    code: string;
    canRetry: boolean;
    copy: PullRequestCopy;
    errorText: (code: string) => string;
}) {
    const { openPullRequestMutation } = useBoardCardCrud(boardId);
    return (
        <Alert variant="destructive">
            <AlertTitle>{copy.errorTitle}</AlertTitle>
            <AlertDescription className="flex flex-col items-start gap-3">
                <span>{errorText(code)}</span>
                {canRetry ? (
                    <Button
                        disabled={openPullRequestMutation.isPending}
                        onClick={() => openPullRequestMutation.mutate(card)}
                        size="sm"
                        variant="outline"
                    >
                        {openPullRequestMutation.isPending
                            ? copy.retrying
                            : copy.retry}
                    </Button>
                ) : null}
            </AlertDescription>
        </Alert>
    );
}

function OpenPullRequestState({
    board,
    card,
    pullRequest,
    copy,
    errorText,
    openInfra,
    boardsDictionary,
}: {
    board: BoardViewDTO;
    card: CardDTO;
    pullRequest: CardPullRequestDTO;
    copy: PullRequestCopy;
    errorText: (code: string) => string;
    openInfra: InfraPendingItem[];
    boardsDictionary: BoardsDictionary;
}) {
    return (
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
                <PullRequestActions
                    board={board}
                    boardsDictionary={boardsDictionary}
                    card={card}
                    copy={copy}
                    errorText={errorText}
                    openInfra={openInfra}
                    pullRequest={pullRequest}
                />
            ) : null}
            <p className="text-muted-foreground text-xs">
                {isDiscarding(card) ? copy.mergeNoteDiscard : copy.mergeNote}
            </p>
        </>
    );
}

/** With the base broken, the action sits beside the fix instead. */
function RevertAtPanelEnd(props: CardPullRequestProps) {
    const { pullRequest } = props.card;
    return pullRequest === null || pullRequest.baseCheckFailure ? null : (
        <RevertDeliveryButton {...props} />
    );
}

/** The card's pull request: link, CI and reviews, or why the board could not open it. */
export function CardPullRequest({
    board,
    card,
    boardsDictionary,
}: CardPullRequestProps) {
    const { dictionary } = getDictionary();
    const { syncPullRequestMutation, markInfraPendingMutation } =
        useBoardCardCrud(board.id);
    const { data: events } = useListCardEvents(board.id, card.slug);
    const infraItems = infraPendingOf(events);
    const copy = boardsDictionary.cardDetail.pullRequest;
    const { pullRequest, pullRequestError } = card;
    const utilsCopy = dictionary.packages.utils;
    const errorText = (code: string) =>
        (utilsCopy.apiErrors as Record<string, string>)[code] ??
        utilsCopy.error.unexpected;
    const onPullRequestStage =
        card.lane === "stage" &&
        card.stageKey === findPullRequestStage(board.config)?.key;
    const failure =
        pullRequestError !== null &&
        pullRequest?.state !== "open" &&
        onPullRequestStage
            ? pullRequestError
            : null;
    if (pullRequest === null && failure === null) {
        return null;
    }
    const pendingCommand =
        pullRequest?.pendingComment === true
            ? (findPullRequestStage(board.config)?.onPrComment ?? null)
            : null;

    return (
        <Card className="gap-4 p-4" data-testid="card-pull-request">
            <h2 className="font-semibold text-sm tracking-tight">
                {copy.title}
            </h2>
            {failure === null ? null : (
                <OpeningFailure
                    boardId={board.id}
                    canRetry={canTriggerStages(board.access.effectiveRole)}
                    card={card}
                    code={failure.code}
                    copy={copy}
                    errorText={errorText}
                />
            )}
            {pullRequest === null ? null : (
                <>
                    <CardBaseChecksFailure
                        board={board}
                        boardsDictionary={boardsDictionary}
                        card={card}
                        pullRequest={pullRequest}
                    />
                    <PullRequestDetails
                        checksOptional={
                            !pullRequestRequiresChecks(board.config)
                        }
                        copy={copy}
                        pendingCommand={pendingCommand}
                        pullRequest={pullRequest}
                    />
                </>
            )}
            {infraItems.length > 0 ? (
                <div className="flex flex-col gap-2">
                    <h3 className="font-medium text-sm">
                        {boardsDictionary.cardDetail.infraPending.title}
                    </h3>
                    <InfraPendingList
                        boardsDictionary={boardsDictionary}
                        isPending={markInfraPendingMutation.isPending}
                        items={infraItems}
                        onToggle={
                            canTriggerStages(board.access.effectiveRole)
                                ? (item) =>
                                      markInfraPendingMutation.mutate({
                                          slug: card.slug,
                                          eventId: item.eventId,
                                          index: item.index,
                                          done: item.done === null,
                                      })
                                : undefined
                        }
                        stageName={(stageKey) =>
                            stageColumnName(
                                board.config,
                                stageKey,
                                boardsDictionary
                            )
                        }
                    />
                </div>
            ) : null}
            {pullRequest?.state === "open" ? (
                <OpenPullRequestState
                    board={board}
                    boardsDictionary={boardsDictionary}
                    card={card}
                    copy={copy}
                    errorText={errorText}
                    openInfra={infraItems.filter((item) => item.done === null)}
                    pullRequest={pullRequest}
                />
            ) : null}
            {pullRequest?.state === "open" || failure !== null ? (
                <PullRequestSync
                    card={card}
                    copy={copy}
                    mutation={syncPullRequestMutation}
                />
            ) : null}
            <RevertAtPanelEnd
                board={board}
                boardsDictionary={boardsDictionary}
                card={card}
            />
        </Card>
    );
}
