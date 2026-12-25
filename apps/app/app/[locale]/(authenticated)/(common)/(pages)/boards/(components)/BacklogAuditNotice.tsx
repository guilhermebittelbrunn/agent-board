"use client";

import {
    Alert,
    AlertDescription,
    AlertTitle,
} from "@repo/design-system/components/ui/alert";
import {
    Button,
    buttonVariants,
} from "@repo/design-system/components/ui/button";
import { isBacklogAuditLive } from "@repo/kanban-contract";
import type {
    BacklogAuditDTO,
    BacklogSuspectDTO,
    BoardViewDTO,
} from "@repo/sdk/src/types";
import { ClipboardCheckIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { useFormatDisplayDateTime } from "@/shared/lib/formatDisplayDateTime";
import { useBoardBacklogAuditCrud } from "../(hooks)/useBoardBacklogAuditCrud";
import { useFindBoardBacklogAudit } from "../(hooks)/useFindBoardBacklogAudit";
import { BacklogAuditConfirmDialog } from "./BacklogAuditConfirmDialog";
import { BacklogAuditReportDialog } from "./BacklogAuditReportDialog";
import { backlogAuditStatusText } from "./backlogAuditStatusText";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

type BacklogAuditNoticeProps = {
    board: BoardViewDTO;
    boardsDictionary: BoardsDictionary;
    canTrigger: boolean;
    cardHref: (slug: string) => string;
    credentialsHref: string;
};

function SuspectItem({
    suspect,
    boardsDictionary,
    cardHref,
}: {
    suspect: BacklogSuspectDTO;
    boardsDictionary: BoardsDictionary;
    cardHref: (slug: string) => string;
}) {
    const auditCopy = boardsDictionary.board.backlogAudit;
    const hidden = suspect.blockingTotal - suspect.blocking.length;

    return (
        <li className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
            <span className="break-all font-mono text-xs" translate="no">
                {suspect.slug}
            </span>
            <span aria-hidden>·</span>
            {suspect.blocking.length === 0 ? (
                <span>{auditCopy.blocksNone}</span>
            ) : (
                <>
                    <span>{auditCopy.blocks}</span>
                    {suspect.blocking.map((card) => (
                        <Link
                            className="break-all rounded-xs font-mono text-signal text-xs underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                            href={cardHref(card.slug)}
                            key={card.slug}
                            translate="no"
                        >
                            {card.slug}
                        </Link>
                    ))}
                    {hidden > 0 ? (
                        <span>
                            {fillMessage(auditCopy.blocksMore, {
                                count: hidden,
                            })}
                        </span>
                    ) : null}
                </>
            )}
        </li>
    );
}

function AuditProgress({
    audit,
    board,
    boardsDictionary,
}: {
    audit: BacklogAuditDTO;
    board: BoardViewDTO;
    boardsDictionary: BoardsDictionary;
}) {
    const auditCopy = boardsDictionary.board.backlogAudit;
    const formatDateTime = useFormatDisplayDateTime();

    return (
        <div className="flex flex-col gap-2">
            <p>
                {backlogAuditStatusText(audit, boardsDictionary)}{" "}
                <span className="text-muted-foreground">
                    {fillMessage(auditCopy.requestedBy, {
                        login: audit.requestedByLogin,
                        date: formatDateTime(audit.createdAt),
                    })}
                </span>
            </p>
            <div className="flex flex-wrap items-center gap-2">
                {audit.pullRequest ? (
                    <a
                        className={buttonVariants({
                            size: "sm",
                            variant: "outline",
                        })}
                        href={audit.pullRequest.url}
                        rel="noreferrer"
                        target="_blank"
                    >
                        {fillMessage(auditCopy.openPullRequest, {
                            number: audit.pullRequest.number,
                        })}
                    </a>
                ) : null}
                {audit.summary ? (
                    <BacklogAuditReportDialog
                        audit={audit}
                        baseBranch={board.config.baseBranch}
                        boardsDictionary={boardsDictionary}
                        repository={board.repository}
                    />
                ) : null}
            </div>
        </div>
    );
}

function AuditAction({
    boardsDictionary,
    credentialsHref,
    disabled,
    hasRunner,
    isPending,
    onStart,
}: {
    boardsDictionary: BoardsDictionary;
    credentialsHref: string;
    disabled: boolean;
    hasRunner: boolean;
    isPending: boolean;
    onStart: () => void;
}) {
    const auditCopy = boardsDictionary.board.backlogAudit;

    return (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <Button
                disabled={disabled || !hasRunner}
                loading={isPending}
                onClick={onStart}
                size="sm"
                type="button"
            >
                {isPending ? auditCopy.starting : auditCopy.action}
            </Button>
            {hasRunner ? null : (
                <p className="flex flex-wrap items-center gap-x-2">
                    <span>{auditCopy.noRunner}</span>
                    <Link
                        className="rounded-xs font-medium text-signal underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                        href={credentialsHref}
                    >
                        {auditCopy.noRunnerLink}
                    </Link>
                </p>
            )}
        </div>
    );
}

/** The notice only exists with a suspect spec or an audit still going. */
export function isBacklogAuditNoticeShown(
    suspectTotal: number,
    audit: BacklogAuditDTO | null
): boolean {
    return (
        suspectTotal > 0 || (audit !== null && isBacklogAuditLive(audit.status))
    );
}

export function backlogAuditTitle(
    suspectTotal: number,
    boardsDictionary: BoardsDictionary
): string {
    const auditCopy = boardsDictionary.board.backlogAudit;
    return suspectTotal === 1
        ? auditCopy.titleOne
        : fillMessage(auditCopy.title, { count: suspectTotal });
}

/**
 * Specs the board saw ship through a merged pull request while the repository still lists them as
 * not delivered, and the audit that archives them. Hidden when there is nothing to say.
 */
export function BacklogAuditNotice({
    board,
    boardsDictionary,
    canTrigger,
    cardHref,
    credentialsHref,
}: BacklogAuditNoticeProps) {
    const auditCopy = boardsDictionary.board.backlogAudit;
    const [isConfirming, setIsConfirming] = useState(false);
    const { data: audit, isLoading } = useFindBoardBacklogAudit(board.id, true);
    const { createAuditMutation } = useBoardBacklogAuditCrud(board.id);

    const suspects = board.backlogSync?.suspects ?? [];
    const suspectTotal = board.backlogSync?.suspectTotal ?? 0;
    const isLive = audit !== null && isBacklogAuditLive(audit.status);
    if (!isBacklogAuditNoticeShown(suspectTotal, audit)) {
        return null;
    }

    const canStart = canTrigger && !isLive;
    const hiddenSuspects = suspectTotal - suspects.length;
    const title = backlogAuditTitle(suspectTotal, boardsDictionary);

    return (
        <>
            <Alert>
                <ClipboardCheckIcon aria-hidden />
                <AlertTitle>{title}</AlertTitle>
                <AlertDescription>
                    <div className="flex flex-col gap-3">
                        <p>{auditCopy.description}</p>
                        {suspects.length > 0 ? (
                            <ul className="flex flex-col gap-1">
                                {suspects.map((suspect) => (
                                    <SuspectItem
                                        boardsDictionary={boardsDictionary}
                                        cardHref={cardHref}
                                        key={suspect.slug}
                                        suspect={suspect}
                                    />
                                ))}
                                {hiddenSuspects > 0 ? (
                                    <li>
                                        {fillMessage(auditCopy.more, {
                                            count: hiddenSuspects,
                                        })}
                                    </li>
                                ) : null}
                            </ul>
                        ) : null}
                        {audit ? (
                            <AuditProgress
                                audit={audit}
                                board={board}
                                boardsDictionary={boardsDictionary}
                            />
                        ) : null}
                        {canTrigger ? null : <p>{auditCopy.noPermission}</p>}
                        {canStart ? (
                            <AuditAction
                                boardsDictionary={boardsDictionary}
                                credentialsHref={credentialsHref}
                                disabled={isLoading}
                                hasRunner={
                                    board.executor !== null &&
                                    board.executor !== "cloud"
                                }
                                isPending={createAuditMutation.isPending}
                                onStart={() => setIsConfirming(true)}
                            />
                        ) : null}
                    </div>
                </AlertDescription>
            </Alert>
            <BacklogAuditConfirmDialog
                boardsDictionary={boardsDictionary}
                command={board.config.specAuthoring.command}
                isPending={createAuditMutation.isPending}
                onCancel={() => setIsConfirming(false)}
                onConfirm={() =>
                    createAuditMutation.mutate(undefined, {
                        onSettled: () => setIsConfirming(false),
                    })
                }
                open={isConfirming}
            />
        </>
    );
}
