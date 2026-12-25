import {
    ATTACHMENT_MAX_BYTES,
    type AttachmentLink,
    type AttachmentType,
} from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { CardAttachmentRecord } from "@/(shared)/mappers/card.mapper";
import { cleanAttachmentName } from "./attachment-name";
import {
    isAttachmentObjectPath,
    isOwnedBy,
    isStorageConfigured,
    objectIdOf,
    readObjectMetadata,
} from "./storage";

export type UploadRefusal = { ok: false; code: string; status: number };

const refuse = (code: string, status: number): UploadRefusal => ({
    ok: false,
    code,
    status,
});

const extensionOf = (path: string): string =>
    path.slice(path.lastIndexOf(".") + 1);

/**
 * Checks each attachment the client named: the path has the upload shape, belongs to the
 * person asking and exists in the bucket. Type and size come from the stored object.
 */
export async function resolveUploadedAttachments(
    items: AttachmentLink[],
    ownerId: string,
    rule: {
        accepts: (contentType: string) => boolean;
        invalidCode: string;
    }
): Promise<{ ok: true; value: CardAttachmentRecord[] } | UploadRefusal> {
    if (items.length === 0) {
        return { ok: true, value: [] };
    }
    if (!isStorageConfigured()) {
        return refuse(
            "STORAGE_NOT_CONFIGURED",
            HTTP_STATUS.SERVICE_UNAVAILABLE
        );
    }
    const paths = new Set(items.map((item) => item.path));
    const invalid = refuse(rule.invalidCode, HTTP_STATUS.UNPROCESSABLE_ENTITY);
    if (
        paths.size !== items.length ||
        items.some(
            (item) =>
                !(
                    isAttachmentObjectPath(item.path) &&
                    isOwnedBy(item.path, ownerId)
                )
        )
    ) {
        return invalid;
    }

    let metadata: Awaited<ReturnType<typeof readObjectMetadata>>[];
    try {
        metadata = await Promise.all(
            items.map((item) => readObjectMetadata(item.path))
        );
    } catch {
        return refuse("UPLOAD_FAILED", HTTP_STATUS.SERVICE_UNAVAILABLE);
    }

    const attachments: CardAttachmentRecord[] = [];
    for (const [index, item] of items.entries()) {
        const stored = metadata[index];
        if (
            !(stored && rule.accepts(stored.contentType)) ||
            stored.size > ATTACHMENT_MAX_BYTES
        ) {
            return invalid;
        }
        attachments.push({
            id: objectIdOf(item.path),
            name: cleanAttachmentName(item.name, extensionOf(item.path)),
            contentType: stored.contentType as AttachmentType,
            size: stored.size,
            path: item.path,
        });
    }
    return { ok: true, value: attachments };
}
