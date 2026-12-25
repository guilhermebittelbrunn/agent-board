"use client";

import type { BoardConfig } from "@repo/kanban-contract";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { ImagePreviewGrid } from "./ImagePreviewGrid";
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
    const artifactsCopy = boardsDictionary.cardDetail.artifacts;
    const imagesCopy = artifactsCopy.images;
    const previews = images.map((event) => {
        const stage =
            stageColumnName(config, event.stageKey, boardsDictionary) ??
            event.stageKey ??
            "";
        const isExpired = event.artifact.expiredAt !== null;
        return {
            id: event.id,
            name:
                event.artifact.label ??
                fillMessage(imagesCopy.untitled, { stage }),
            url: isExpired ? null : event.artifact.previewUrl,
            unavailableText: isExpired
                ? imagesCopy.expired
                : imagesCopy.unavailable,
            description: fillMessage(artifactsCopy.stage, { stage }),
        };
    });
    return <ImagePreviewGrid images={previews} openLabel={imagesCopy.open} />;
}
