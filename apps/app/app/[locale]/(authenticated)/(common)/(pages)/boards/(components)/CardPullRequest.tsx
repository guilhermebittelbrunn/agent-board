"use client";

import {
    Alert,
    AlertDescription,
    AlertTitle,
} from "@repo/design-system/components/ui/alert";
import { Badge } from "@repo/design-system/components/ui/badge";
import { Button } from "@repo/design-system/components/ui/button";
import { Card } from "@repo/design-system/components/ui/card";
import { cn } from "@repo/design-system/lib/utils";
import { getDictionary } from "@repo/internationalization/client";
import { canTriggerStages, findPullRequestStage } from "@repo/kanban-contract";
import type {
    BoardViewDTO,
    CardDTO,
    CardPullRequestDTO,
} from "@repo/sdk/src/types";
import { useFormatDisplayDateTime } from "@/shared/lib/formatDisplayDateTime";
import { useBoardCardCrud } from "../(hooks)/useBoardCardCrud";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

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

const SUBHEADING_CLASS =
    "flex flex-wrap items-baseline justify-between gap-x-2 font-medium text-muted-foreground text-xs";

function conclusionText(conclusion: string, copy: PullRequestCopy): string {
    const known = copy.checks.conclusion as Record<string, string>;
    return (
        known[conclusion] ??
        fillMessage(copy.checks.conclusion.other, { conclusion })
    );
}

function PullRequestDetails({
    pullRequest,
    copy,
    pendingCommand,
}: {
    pullRequest: CardPullRequestDTO;
    copy: PullRequestCopy;
    pendingCommand: string | null;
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
            <section className="flex flex-col gap-1.5">
                <h3 className={SUBHEADING_CLASS}>
                    {copy.checks.title}
                    {pullRequest.checks.length > 0 ? (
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
                {pullRequest.checks.length === 0 ? (
                    <p className="text-muted-foreground text-sm">
                        {copy.checks.empty}
                    </p>
                ) : (
                    <ul className="flex flex-col gap-1 text-sm">
                        {pullRequest.checks.map((check) => (
                            <li
                                className="flex items-center gap-2"
                                key={check.app}
                            >
                                <span
                                    aria-hidden
                                    className={cn(
                                        "size-1.5 shrink-0 rounded-full",
                                        CONCLUSION_DOT[check.conclusion] ??
                                            "bg-muted-foreground/60"
                                    )}
                                />
                                <span className="min-w-0 flex-1 truncate">
                                    {check.name}
                                </span>
                                <span className="shrink-0 text-muted-foreground text-xs">
                                    {conclusionText(check.conclusion, copy)}
                                </span>
                            </li>
                        ))}
                    </ul>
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

/** The card's pull request: link, CI and reviews, or why the board could not open it. */
export function CardPullRequest({
    board,
    card,
    boardsDictionary,
}: CardPullRequestProps) {
    const { dictionary } = getDictionary();
    const { openPullRequestMutation } = useBoardCardCrud(board.id);
    const copy = boardsDictionary.cardDetail.pullRequest;
    const { pullRequest, pullRequestError } = card;
    const utilsCopy = dictionary.packages.utils;
    const errorText = (code: string) =>
        (utilsCopy.apiErrors as Record<string, string>)[code] ??
        utilsCopy.error.unexpected;
    const onPullRequestStage =
        card.lane === "stage" &&
        card.stageKey === findPullRequestStage(board.config)?.key;
    const showError =
        pullRequestError !== null &&
        pullRequest?.state !== "open" &&
        onPullRequestStage;
    const canRetry = showError && canTriggerStages(board.access.effectiveRole);
    if (pullRequest === null && !showError) {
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
            {showError ? (
                <Alert variant="destructive">
                    <AlertTitle>{copy.errorTitle}</AlertTitle>
                    <AlertDescription className="flex flex-col items-start gap-3">
                        <span>{errorText(pullRequestError.code)}</span>
                        {canRetry ? (
                            <Button
                                disabled={openPullRequestMutation.isPending}
                                onClick={() =>
                                    openPullRequestMutation.mutate(card)
                                }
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
            ) : null}
            {pullRequest === null ? null : (
                <PullRequestDetails
                    copy={copy}
                    pendingCommand={pendingCommand}
                    pullRequest={pullRequest}
                />
            )}
            {pullRequest?.state === "open" ? (
                <p className="text-muted-foreground text-xs">
                    {copy.mergeNote}
                </p>
            ) : null}
        </Card>
    );
}
