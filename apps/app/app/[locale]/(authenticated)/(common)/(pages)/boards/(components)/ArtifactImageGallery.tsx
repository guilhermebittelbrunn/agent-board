"use client";

import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from "@repo/design-system/components/ui/dialog";
import type { BoardConfig } from "@repo/kanban-contract";
import Image from "next/image";
import { useState } from "react";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import type { CardImageArtifactEvent } from "./latestArtifacts";
import { stageColumnName } from "./stageColumnName";

type ArtifactImageGalleryProps = {
    images: CardImageArtifactEvent[];
    config: BoardConfig;
    boardsDictionary: BoardsDictionary;
};

/** Thumbnails of the pictures the stages uploaded; each one opens full size in a dialog. */
export function ArtifactImageGallery({
    images,
    config,
    boardsDictionary,
}: ArtifactImageGalleryProps) {
    const imagesCopy = boardsDictionary.cardDetail.artifacts.images;
    const [openId, setOpenId] = useState<string | null>(null);
    const [failedIds, setFailedIds] = useState<ReadonlySet<string>>(
        () => new Set()
    );

    const stageOf = (event: CardImageArtifactEvent) =>
        stageColumnName(config, event.stageKey, boardsDictionary) ??
        event.stageKey ??
        "";
    const nameOf = (event: CardImageArtifactEvent) =>
        event.artifact.label ??
        fillMessage(imagesCopy.untitled, { stage: stageOf(event) });
    const isExpired = (event: CardImageArtifactEvent) =>
        event.artifact.expiredAt !== null;
    const unavailableText = (event: CardImageArtifactEvent) =>
        isExpired(event) ? imagesCopy.expired : imagesCopy.unavailable;
    const urlOf = (event: CardImageArtifactEvent) =>
        isExpired(event) || failedIds.has(event.id)
            ? null
            : event.artifact.previewUrl;
    const markFailed = (id: string) =>
        setFailedIds((current) => new Set(current).add(id));

    const opened = images.find((event) => event.id === openId) ?? null;
    const openedUrl = opened ? urlOf(opened) : null;

    return (
        <>
            <ul className="grid grid-cols-2 gap-2">
                {images.map((event) => {
                    const name = nameOf(event);
                    const url = urlOf(event);
                    return (
                        <li key={event.id}>
                            <button
                                aria-label={fillMessage(imagesCopy.open, {
                                    label: name,
                                })}
                                className="group flex w-full flex-col gap-1 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default"
                                disabled={url === null}
                                onClick={() => setOpenId(event.id)}
                                type="button"
                            >
                                <span className="relative block aspect-video w-full overflow-hidden rounded-md border border-border bg-muted">
                                    {url === null ? (
                                        <span className="flex size-full items-center justify-center p-2 text-center text-muted-foreground text-xs">
                                            {unavailableText(event)}
                                        </span>
                                    ) : (
                                        <Image
                                            alt=""
                                            className="object-cover object-top transition-opacity group-hover:opacity-90"
                                            fill
                                            onError={() => markFailed(event.id)}
                                            sizes="(max-width: 768px) 50vw, 200px"
                                            src={url}
                                            unoptimized
                                        />
                                    )}
                                </span>
                                <span className="truncate text-muted-foreground text-xs">
                                    {name}
                                </span>
                            </button>
                        </li>
                    );
                })}
            </ul>
            <Dialog
                onOpenChange={(next) => {
                    if (!next) {
                        setOpenId(null);
                    }
                }}
                open={opened !== null}
            >
                <DialogContent className="sm:max-w-5xl">
                    {opened ? (
                        <>
                            <DialogHeader>
                                <DialogTitle>{nameOf(opened)}</DialogTitle>
                                <DialogDescription>
                                    {fillMessage(
                                        boardsDictionary.cardDetail.artifacts
                                            .stage,
                                        { stage: stageOf(opened) }
                                    )}
                                </DialogDescription>
                            </DialogHeader>
                            {openedUrl === null ? (
                                <p className="text-muted-foreground text-sm">
                                    {unavailableText(opened)}
                                </p>
                            ) : (
                                <Image
                                    alt={nameOf(opened)}
                                    className="h-auto max-h-[75vh] w-full rounded-md border border-border object-contain"
                                    height={0}
                                    onError={() => markFailed(opened.id)}
                                    sizes="100vw"
                                    src={openedUrl}
                                    unoptimized
                                    width={0}
                                />
                            )}
                        </>
                    ) : null}
                </DialogContent>
            </Dialog>
        </>
    );
}
