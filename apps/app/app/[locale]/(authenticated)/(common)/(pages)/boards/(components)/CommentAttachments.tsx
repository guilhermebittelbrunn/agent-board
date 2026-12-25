"use client";

import type { CardEventViewDTO } from "@repo/sdk/src/types";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { ImagePreviewGrid } from "./ImagePreviewGrid";

/** The pictures of a comment or a stage request. */
export function CommentAttachments({
    event,
    boardsDictionary,
}: {
    event: Extract<CardEventViewDTO, { type: "comment" }>;
    boardsDictionary: BoardsDictionary;
}) {
    const attachmentsCopy = boardsDictionary.imageAttachments;
    const login =
        event.author.kind === "person" ? event.author.login : event.author.name;
    const previews = event.attachments.map((attachment) => {
        const isExpired = attachment.expiredAt !== null;
        return {
            id: attachment.id,
            name: attachment.name,
            url: isExpired ? null : attachment.previewUrl,
            unavailableText: isExpired
                ? attachmentsCopy.expired
                : attachmentsCopy.unavailable,
            description: fillMessage(attachmentsCopy.attachedBy, { login }),
        };
    });
    return (
        <div className="max-w-[calc(70ch+1.5rem)]">
            <ImagePreviewGrid
                images={previews}
                openLabel={boardsDictionary.cardDetail.artifacts.images.open}
            />
        </div>
    );
}
