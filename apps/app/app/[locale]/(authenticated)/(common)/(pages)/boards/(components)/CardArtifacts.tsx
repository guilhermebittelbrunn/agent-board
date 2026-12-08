"use client";

import { buttonVariants } from "@repo/design-system/components/ui/button";
import { artifactPreviewKindOf, type BoardConfig } from "@repo/kanban-contract";
import type { CardEventViewDTO } from "@repo/sdk/src/types";
import { ExternalLink, FileText } from "lucide-react";
import { useContext } from "react";
import { ArtifactImageGallery } from "./ArtifactImageGallery";
import { ArtifactPreviewContext } from "./artifactPreviewContext";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { githubFileUrl } from "./githubFileUrl";
import { artifactImages, latestArtifacts } from "./latestArtifacts";
import { shortSha } from "./shortSha";
import { stageColumnName } from "./stageColumnName";

type CardArtifactsProps = {
    events: CardEventViewDTO[];
    owner: string;
    name: string;
    config: BoardConfig;
    boardsDictionary: BoardsDictionary;
};

const fileNameOf = (path: string) => path.split("/").at(-1) ?? path;

export function CardArtifacts({
    events,
    owner,
    name,
    config,
    boardsDictionary,
}: CardArtifactsProps) {
    const artifactsCopy = boardsDictionary.cardDetail.artifacts;
    const preview = useContext(ArtifactPreviewContext);
    const artifacts = latestArtifacts(events);
    const images = artifactImages(events);

    if (artifacts.length === 0 && images.length === 0) {
        return (
            <div className="flex flex-col gap-0.5 text-sm">
                <p className="font-medium">{artifactsCopy.empty.title}</p>
                <p className="text-muted-foreground">
                    {artifactsCopy.empty.body}
                </p>
            </div>
        );
    }

    const files = (
        <ul className="-mx-2 flex flex-col">
            {artifacts.map((event) => {
                const { path, commitSha } = event.artifact;
                const stage =
                    stageColumnName(config, event.stageKey, boardsDictionary) ??
                    event.stageKey;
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
                            <span
                                className="break-all font-mono text-muted-foreground text-xs"
                                translate="no"
                            >
                                {path}
                            </span>
                            {stage ? (
                                <span className="text-muted-foreground text-xs">
                                    {fillMessage(artifactsCopy.stage, {
                                        stage,
                                    })}
                                </span>
                            ) : null}
                        </span>
                    </>
                );
                if (preview === null || artifactPreviewKindOf(path) === null) {
                    return (
                        <li key={path}>
                            <a
                                aria-label={fillMessage(
                                    artifactsCopy.openOnGithub,
                                    { path }
                                )}
                                className={rowClassName}
                                href={githubUrl}
                                rel="noreferrer noopener"
                                target="_blank"
                            >
                                {row}
                            </a>
                        </li>
                    );
                }
                return (
                    <li className="flex items-start gap-1" key={path}>
                        <button
                            aria-label={fillMessage(artifactsCopy.openPreview, {
                                path,
                            })}
                            className={rowClassName}
                            onClick={() =>
                                preview.open({ eventId: event.id, path: null })
                            }
                            type="button"
                        >
                            {row}
                        </button>
                        <a
                            aria-label={fillMessage(
                                artifactsCopy.openOnGithub,
                                {
                                    path,
                                }
                            )}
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
            })}
        </ul>
    );

    if (images.length === 0) {
        return files;
    }

    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
                <p className="font-medium text-sm">
                    {artifactsCopy.images.title}
                </p>
                <ArtifactImageGallery
                    boardsDictionary={boardsDictionary}
                    config={config}
                    images={images}
                />
            </div>
            {artifacts.length === 0 ? null : files}
        </div>
    );
}
