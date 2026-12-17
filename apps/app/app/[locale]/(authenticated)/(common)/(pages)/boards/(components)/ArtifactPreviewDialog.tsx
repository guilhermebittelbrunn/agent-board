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
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@repo/design-system/components/ui/dialog";
import { Skeleton } from "@repo/design-system/components/ui/skeleton";
import { getDictionary } from "@repo/internationalization/client";
import type { BoardConfig } from "@repo/kanban-contract";
import type {
    BoardViewDTO,
    CardArtifactContentDTO,
    CardDTO,
    CardEventViewDTO,
} from "@repo/sdk/src/types";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import { ArrowLeft, Check, ExternalLink, Link2 } from "lucide-react";
import { useState } from "react";
import { useFormatDisplayDateTime } from "@/shared/lib/formatDisplayDateTime";
import { COMMON_ROUTES } from "../../../paths";
import { useFindCardArtifact } from "../(hooks)/useFindCardArtifact";
import { useListCardEvents } from "../(hooks)/useListCardEvents";
import { ArtifactContent } from "./ArtifactContent";
import type { ArtifactPreviewTarget } from "./artifactPreviewContext";
import { artifactPreviewUrl } from "./artifactPreviewLink";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { githubFileUrl } from "./githubFileUrl";
import { newerArtifactOf } from "./latestArtifacts";
import { shortSha } from "./shortSha";
import { stageColumnName } from "./stageColumnName";

const COPY_FEEDBACK_MS = 2000;

type CopyState = "idle" | "copied" | "failed";

type ArtifactPreviewDialogProps = {
    board: Pick<BoardViewDTO, "id" | "repository"> & { config: BoardConfig };
    card: Pick<CardDTO, "slug">;
    boardsDictionary: BoardsDictionary;
    target: ArtifactPreviewTarget | null;
    canGoBack: boolean;
    onBack: () => void;
    onClose: () => void;
    onOpenRepoFile: (path: string) => void;
    onReplace: (target: ArtifactPreviewTarget) => void;
};

function PreviewBody({
    data,
    error,
    isLoading,
    repository,
    boardsDictionary,
    onOpenRepoFile,
}: {
    data: CardArtifactContentDTO | undefined;
    error: unknown;
    isLoading: boolean;
    repository: Pick<BoardViewDTO["repository"], "owner" | "name">;
    boardsDictionary: BoardsDictionary;
    onOpenRepoFile: (path: string) => void;
}) {
    const { locale } = getDictionary();
    if (error) {
        return (
            <Alert variant="destructive">
                <AlertDescription>
                    {handleClientError(new FormattedError(error, locale))}
                </AlertDescription>
            </Alert>
        );
    }
    if (isLoading || !data) {
        return (
            <output
                aria-label={
                    boardsDictionary.cardDetail.artifacts.preview.loading
                }
                className="flex flex-col gap-2"
            >
                <Skeleton className="h-5 w-2/3" />
                <Skeleton className="h-5 w-full" />
                <Skeleton className="h-5 w-5/6" />
            </output>
        );
    }
    return (
        <ArtifactContent
            boardsDictionary={boardsDictionary}
            content={data.content}
            kind={data.kind}
            links={{
                owner: repository.owner,
                name: repository.name,
                ref: data.commitSha,
                documentPath: data.path,
            }}
            onOpenRepoFile={onOpenRepoFile}
        />
    );
}

type PreviewDescription = {
    path: string;
    commitSha: string;
    attachedAt: string;
    stage: string | null;
    newer: ReturnType<typeof newerArtifactOf>;
    newerStage: string;
    githubUrl: string | null;
};

/** What the header shows: the API answer when it came, the card's own event while it loads. */
function describePreview({
    events,
    data,
    target,
    board,
    boardsDictionary,
}: {
    events: CardEventViewDTO[];
    data: CardArtifactContentDTO | undefined;
    target: ArtifactPreviewTarget | null;
    board: ArtifactPreviewDialogProps["board"];
    boardsDictionary: BoardsDictionary;
}): PreviewDescription {
    const source = events.find((event) => event.id === target?.eventId);
    const sourceArtifact =
        source?.type === "artifact" && source.artifact.kind === "file"
            ? source.artifact
            : null;
    const path = data?.path ?? target?.path ?? sourceArtifact?.path ?? "";
    const commitSha = data?.commitSha ?? sourceArtifact?.commitSha ?? "";
    const attachedAt = data?.attachedAt ?? source?.createdAt ?? "";
    const columnOf = (stageKey: string | null) =>
        stageColumnName(board.config, stageKey, boardsDictionary) ?? stageKey;
    const newer = attachedAt
        ? newerArtifactOf(events, { path, createdAt: attachedAt })
        : null;
    return {
        path,
        commitSha,
        attachedAt,
        stage: source ? columnOf(source.stageKey) : null,
        newer,
        newerStage: newer ? (columnOf(newer.stageKey) ?? "") : "",
        githubUrl: commitSha
            ? githubFileUrl(
                  board.repository.owner,
                  board.repository.name,
                  commitSha,
                  path
              )
            : null,
    };
}

function useCopyPreviewLink(
    boardId: string,
    slug: string,
    target: ArtifactPreviewTarget | null,
    previewCopy: BoardsDictionary["cardDetail"]["artifacts"]["preview"]
) {
    const { dictionary, locale } = getDictionary();
    const [copyState, setCopyState] = useState<CopyState>("idle");

    const copyLink = async () => {
        if (!target) {
            return;
        }
        const cardPath = COMMON_ROUTES(dictionary, locale).boards.card(
            boardId,
            slug
        ).url;
        try {
            await navigator.clipboard.writeText(
                artifactPreviewUrl(
                    `${window.location.origin}${cardPath}`,
                    target
                )
            );
            setCopyState("copied");
        } catch {
            setCopyState("failed");
        }
        setTimeout(() => setCopyState("idle"), COPY_FEEDBACK_MS);
    };

    const copyLabel = {
        idle: previewCopy.copyLink,
        copied: previewCopy.copied,
        failed: previewCopy.copyFailed,
    }[copyState];

    return { copyLink, copyLabel, copyState };
}

/** One file of the repository at the commit a stage recorded, read inside the board. */
export function ArtifactPreviewDialog({
    board,
    card,
    boardsDictionary,
    target,
    canGoBack,
    onBack,
    onClose,
    onOpenRepoFile,
    onReplace,
}: ArtifactPreviewDialogProps) {
    const previewCopy = boardsDictionary.cardDetail.artifacts.preview;
    const formatDateTime = useFormatDisplayDateTime();
    const { data: events } = useListCardEvents(board.id, card.slug);
    const { data, isLoading, error } = useFindCardArtifact(
        board.id,
        card.slug,
        target?.eventId,
        target?.path ?? null
    );

    const { path, commitSha, attachedAt, stage, newer, newerStage, githubUrl } =
        describePreview({ events, data, target, board, boardsDictionary });
    const fileName = path.split("/").at(-1) ?? path;

    const { copyLink, copyLabel, copyState } = useCopyPreviewLink(
        board.id,
        card.slug,
        target,
        previewCopy
    );

    return (
        <Dialog
            onOpenChange={(next) => {
                if (!next) {
                    onClose();
                }
            }}
            open={target !== null}
        >
            <DialogContent className="flex h-dvh max-h-dvh max-w-none flex-col gap-4 rounded-none sm:max-w-none md:h-auto md:max-h-[90dvh] md:max-w-4xl md:rounded-xl">
                <DialogHeader>
                    <DialogTitle className="break-all">{fileName}</DialogTitle>
                    <DialogDescription asChild>
                        <div className="flex flex-col gap-0.5">
                            <span
                                className="break-all font-mono text-xs"
                                translate="no"
                            >
                                {path}
                            </span>
                            {commitSha ? (
                                <span className="text-xs">
                                    {fillMessage(previewCopy.meta, {
                                        sha: shortSha(commitSha),
                                        date: formatDateTime(attachedAt),
                                    })}
                                    {stage
                                        ? ` · ${fillMessage(boardsDictionary.cardDetail.artifacts.stage, { stage })}`
                                        : ""}
                                </span>
                            ) : null}
                        </div>
                    </DialogDescription>
                </DialogHeader>
                <div className="flex flex-wrap items-center gap-2">
                    {canGoBack ? (
                        <Button onClick={onBack} size="sm" variant="outline">
                            <ArrowLeft aria-hidden />
                            {previewCopy.back}
                        </Button>
                    ) : null}
                    <Button onClick={copyLink} size="sm" variant="outline">
                        {copyState === "copied" ? (
                            <Check aria-hidden />
                        ) : (
                            <Link2 aria-hidden />
                        )}
                        <span aria-live="polite">{copyLabel}</span>
                    </Button>
                    {githubUrl ? (
                        <a
                            className={buttonVariants({
                                size: "sm",
                                variant: "outline",
                            })}
                            href={githubUrl}
                            rel="noreferrer noopener"
                            target="_blank"
                        >
                            <ExternalLink aria-hidden />
                            {previewCopy.openOnGithub}
                        </a>
                    ) : null}
                </div>
                {newer ? (
                    <Alert>
                        <AlertTitle>{previewCopy.newer.title}</AlertTitle>
                        <AlertDescription>
                            <p>
                                {fillMessage(previewCopy.newer.body, {
                                    stage: newerStage,
                                    sha: shortSha(newer.artifact.commitSha),
                                    date: formatDateTime(newer.createdAt),
                                })}
                            </p>
                            <Button
                                className="mt-2"
                                onClick={() =>
                                    onReplace({
                                        eventId: newer.id,
                                        path: null,
                                    })
                                }
                                size="sm"
                                variant="outline"
                            >
                                {previewCopy.newer.action}
                            </Button>
                        </AlertDescription>
                    </Alert>
                ) : null}
                <div className="min-h-0 flex-1 overflow-y-auto">
                    <PreviewBody
                        boardsDictionary={boardsDictionary}
                        data={data}
                        error={error}
                        isLoading={isLoading}
                        onOpenRepoFile={onOpenRepoFile}
                        repository={board.repository}
                    />
                </div>
            </DialogContent>
        </Dialog>
    );
}
