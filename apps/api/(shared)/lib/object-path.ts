import type { ArtifactImageType } from "@repo/kanban-contract";
import type { CardEventDTO } from "@repo/sdk/src/types";

/** Names of bucket objects, kept apart from the client so a repository can use them without the environment. */
export const UPLOAD_PREFIX = "uploads";

const OBJECT_EXTENSION_RE = /\.[a-z]+$/;

/** The object name without its extension: the UUID an attachment is known by. */
export const objectIdOf = (path: string): string =>
    path.slice(path.lastIndexOf("/") + 1).replace(OBJECT_EXTENSION_RE, "");

/**
 * Everything an owner ever uploaded lives under this one prefix, whatever the resource,
 * which is what lets an erasure sweep by prefix instead of gaining a step per feature.
 */
export const ownerPrefix = (ownerId: string): string =>
    `${UPLOAD_PREFIX}/${ownerId}/`;

export const isOwnedBy = (path: string, ownerId: string): boolean =>
    path.startsWith(ownerPrefix(ownerId));

export const ARTIFACT_IMAGE_EXTENSION: Record<ArtifactImageType, string> = {
    "image/png": "png",
    "image/jpeg": "jpg",
    "image/webp": "webp",
};

/** Where the upload route put a comment's picture: under its author, named by its id. */
export const commentAttachmentPath = (input: {
    authorId: string;
    id: string;
    contentType: ArtifactImageType;
}): string =>
    `${ownerPrefix(input.authorId)}${input.id}.${ARTIFACT_IMAGE_EXTENSION[input.contentType]}`;

/** The stored objects of a comment's pictures that are still there. */
export function commentAttachmentPaths(event: CardEventDTO): string[] {
    if (event.type !== "comment" || event.author.kind !== "person") {
        return [];
    }
    const { userId } = event.author;
    return event.attachments
        .filter((attachment) => attachment.expiredAt === null)
        .map(({ id, contentType }) =>
            commentAttachmentPath({ authorId: userId, id, contentType })
        );
}
