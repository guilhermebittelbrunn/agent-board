import { logEvent } from "@repo/shared/utils/helpers/log";
import { isFirestoreQuotaError } from "@/(shared)/infra/firestore-errors";
import type { PendingUploadRecord } from "@/(shared)/mappers/pending-upload.mapper";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { cardEventRepository } from "@/(shared)/repositories/card-event.repository";
import { pendingUploadRepository } from "@/(shared)/repositories/pending-upload.repository";
import { userRepository } from "@/(shared)/repositories/user.repository";
import { deleteObjects, objectIdOf } from "./storage";

export const UPLOAD_CLEANUP_PER_RUN = 100;

export type UploadCleanupResult = { removed: number; failed: number };

const errorName = (error: unknown): string =>
    error instanceof Error ? error.name : "unknown";

/**
 * Removes files already registered for removal. A failure is only logged: the record
 * stays, and the daily cleanup tries again.
 */
export async function removeUploads(paths: string[]): Promise<void> {
    try {
        await deleteObjects(paths);
        await Promise.all(
            paths.map((path) =>
                pendingUploadRepository.remove(objectIdOf(path))
            )
        );
    } catch (error) {
        logEvent("storage", "upload_remove_failed", {
            count: paths.length,
            name: errorName(error),
        });
    }
}

/**
 * A version of the API that does not know the pending records can link a file and leave its
 * record behind, and a deleted object does not come back.
 */
async function isCited(upload: PendingUploadRecord): Promise<boolean> {
    if (await cardEventRepository.findByAttachment(upload.id)) {
        return true;
    }
    const owner = await userRepository.findById(upload.ownerId);
    if (owner?.avatar === upload.path) {
        return true;
    }
    return await cardRepository.citesRequestAttachment(
        upload.boardId,
        upload.ownerId,
        upload.id
    );
}

/** Deletes files uploaded and never linked, and those of deleted comments the bucket refused. */
export async function sweepPendingUploads(
    now: Date
): Promise<UploadCleanupResult> {
    const result: UploadCleanupResult = { removed: 0, failed: 0 };
    const due = await pendingUploadRepository.listDue(
        now,
        UPLOAD_CLEANUP_PER_RUN
    );
    for (const upload of due) {
        try {
            if (!(await pendingUploadRepository.markRemoving(upload.id))) {
                continue;
            }
            if (await isCited(upload)) {
                logEvent("storage", "upload_cleanup_cited", {
                    boardId: upload.boardId,
                });
            } else {
                await deleteObjects([upload.path]);
                result.removed += 1;
            }
            await pendingUploadRepository.remove(upload.id);
        } catch (error) {
            if (isFirestoreQuotaError(error)) {
                throw error;
            }
            result.failed += 1;
            logEvent("storage", "upload_cleanup_failed", {
                boardId: upload.boardId,
                name: errorName(error),
            });
        }
    }
    return result;
}
