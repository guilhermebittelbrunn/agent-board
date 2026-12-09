"use client";

import { buttonVariants } from "@repo/design-system/components/ui/button";
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from "@repo/design-system/components/ui/collapsible";
import { artifactPreviewKindOf, type BoardConfig } from "@repo/kanban-contract";
import type { CardEventViewDTO } from "@repo/sdk/src/types";
import { ChevronDownIcon, ExternalLink, FileText } from "lucide-react";
import { useContext, useId } from "react";
import { useFormatDisplayDateTime } from "@/shared/lib/formatDisplayDateTime";
import { ArtifactImageGallery } from "./ArtifactImageGallery";
import { ArtifactPreviewContext } from "./artifactPreviewContext";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { githubFileUrl } from "./githubFileUrl";
import {
    type ArtifactStageGroup,
    type CardFileArtifactEvent,
    groupArtifactsByStage,
} from "./latestArtifacts";
import { shortSha } from "./shortSha";
import { stageColumnName, stageKeysInColumnOrder } from "./stageColumnName";

type CardArtifactsProps = {
    events: CardEventViewDTO[];
    owner: string;
    name: string;
    config: BoardConfig;
    boardsDictionary: BoardsDictionary;
};

const fileNameOf = (path: string) => path.split("/").at(-1) ?? path;

type FileRowProps = Pick<
    CardArtifactsProps,
    "owner" | "name" | "boardsDictionary"
> & { event: CardFileArtifactEvent };

function ArtifactFileRow({
    event,
    owner,
    name,
    boardsDictionary,
}: FileRowProps) {
    const artifactsCopy = boardsDictionary.cardDetail.artifacts;
    const preview = useContext(ArtifactPreviewContext);
    const summaryId = useId();
    const { path, commitSha, summary } = event.artifact;
    const describedBy = summary ? summaryId : undefined;
    const githubUrl = githubFileUrl(owner, name, commitSha, path);
    const rowClassName =
        "group flex min-w-0 flex-1 items-start gap-2.5 rounded-md px-2 py-1.5 text-left transition-colors hover:bg-accent";
    const row = (
        <>
            <FileText
                aria-hidden
                className="mt-0.5 size-4 shrink-0 text-muted-foreground"
            />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex items-baseline justify-between gap-2">
                    <span className="min-w-0 truncate font-medium text-sm group-hover:text-signal">
                        {fileNameOf(path)}
                    </span>
                    <span
                        className="shrink-0 font-mono text-muted-foreground text-xs tabular-nums"
                        translate="no"
                    >
                        {shortSha(commitSha)}
                    </span>
                </span>
                {summary ? (
                    <span
                        className="whitespace-pre-line break-words text-muted-foreground text-sm"
                        id={summaryId}
                    >
                        {summary}
                    </span>
                ) : (
                    <span className="text-muted-foreground text-xs italic">
                        {artifactsCopy.noSummary}
                    </span>
                )}
            </span>
        </>
    );

    if (preview === null || artifactPreviewKindOf(path) === null) {
        return (
            <li>
                <a
                    aria-describedby={describedBy}
                    aria-label={fillMessage(artifactsCopy.openOnGithub, {
                        path,
                    })}
                    className={rowClassName}
                    href={githubUrl}
                    rel="noreferrer noopener"
                    target="_blank"
                    title={path}
                >
                    {row}
                </a>
            </li>
        );
    }
    return (
        <li className="flex items-start gap-1">
            <button
                aria-describedby={describedBy}
                aria-label={fillMessage(artifactsCopy.openPreview, { path })}
                className={rowClassName}
                onClick={() => preview.open({ eventId: event.id, path: null })}
                title={path}
                type="button"
            >
                {row}
            </button>
            <a
                aria-label={fillMessage(artifactsCopy.openOnGithub, { path })}
                className={buttonVariants({
                    size: "icon-sm",
                    variant: "ghost",
                })}
                href={githubUrl}
                rel="noreferrer noopener"
                target="_blank"
            >
                <ExternalLink aria-hidden />
            </a>
        </li>
    );
}

type StageSectionProps = Omit<CardArtifactsProps, "events"> & {
    group: ArtifactStageGroup;
    Heading: "h3" | "h4";
};

function ArtifactStageSection({
    group,
    Heading,
    owner,
    name,
    config,
    boardsDictionary,
}: StageSectionProps) {
    const title =
        stageColumnName(config, group.stageKey, boardsDictionary) ??
        group.stageKey ??
        boardsDictionary.cardDetail.artifacts.groups.noStage;

    return (
        <section className="flex flex-col gap-2">
            <Heading className="px-2 font-medium text-sm">{title}</Heading>
            {group.files.length > 0 ? (
                <ul className="flex flex-col">
                    {group.files.map((event) => (
                        <ArtifactFileRow
                            boardsDictionary={boardsDictionary}
                            event={event}
                            key={event.artifact.path}
                            name={name}
                            owner={owner}
                        />
                    ))}
                </ul>
            ) : null}
            {group.images.length > 0 ? (
                <div className="px-2">
                    <ArtifactImageGallery
                        boardsDictionary={boardsDictionary}
                        config={config}
                        images={group.images}
                    />
                </div>
            ) : null}
        </section>
    );
}

export function CardArtifacts({
    events,
    owner,
    name,
    config,
    boardsDictionary,
}: CardArtifactsProps) {
    const artifactsCopy = boardsDictionary.cardDetail.artifacts;
    const formatDateTime = useFormatDisplayDateTime();
    const { current, beforeReopen } = groupArtifactsByStage(
        events,
        stageKeysInColumnOrder(config)
    );

    if (current.length === 0 && beforeReopen === null) {
        return (
            <div className="flex flex-col gap-0.5 text-sm">
                <p className="font-medium">{artifactsCopy.empty.title}</p>
                <p className="text-muted-foreground">
                    {artifactsCopy.empty.body}
                </p>
            </div>
        );
    }

    const sectionProps = { owner, name, config, boardsDictionary };

    return (
        <div className="-mx-2 flex flex-col gap-6">
            {current.map((group) => (
                <ArtifactStageSection
                    group={group}
                    Heading="h3"
                    key={group.stageKey ?? ""}
                    {...sectionProps}
                />
            ))}
            {beforeReopen ? (
                <Collapsible className="flex flex-col gap-2">
                    <CollapsibleTrigger
                        className={buttonVariants({
                            variant: "ghost",
                            className:
                                "group w-fit gap-2 px-2 font-medium text-sm [&[data-state=open]>svg]:rotate-180",
                        })}
                    >
                        {fillMessage(artifactsCopy.groups.beforeReopen, {
                            date: formatDateTime(beforeReopen.reopenedAt),
                        })}
                        <ChevronDownIcon
                            aria-hidden
                            className="size-4 transition-transform duration-150 ease-(--ease-out)"
                        />
                    </CollapsibleTrigger>
                    <CollapsibleContent className="flex flex-col gap-6">
                        {beforeReopen.groups.map((group) => (
                            <ArtifactStageSection
                                group={group}
                                Heading="h4"
                                key={group.stageKey ?? ""}
                                {...sectionProps}
                            />
                        ))}
                    </CollapsibleContent>
                </Collapsible>
            ) : null}
        </div>
    );
}
