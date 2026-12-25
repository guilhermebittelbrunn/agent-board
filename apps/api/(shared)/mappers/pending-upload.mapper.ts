import { normalizeFirestoreInstant } from "@repo/shared/utils";
import Mapper from "./Mapper";

export const PENDING_UPLOAD_TABLE = "pendingUpload";
export const UNLINKED_UPLOAD_TTL_MS = 86_400_000;

/** A file stored in the bucket that no record cites yet; the id is the object's UUID. */
export type PendingUploadRecord = {
    id: string;
    path: string;
    ownerId: string;
    boardId: string;
    removeAfter: string;
    removing: boolean;
};

type PendingUploadRow = Record<string, unknown> & { id: string };

class PendingUploadMapper extends Mapper<
    PendingUploadRow,
    PendingUploadRecord
> {
    toDTO(row: PendingUploadRow): PendingUploadRecord {
        return {
            id: row.id,
            path: String(row.path ?? ""),
            ownerId: String(row.ownerId ?? ""),
            boardId: String(row.boardId ?? ""),
            removeAfter: normalizeFirestoreInstant(row.removeAfter),
            removing: row.removing === true,
        };
    }

    toPersistence(input: Partial<PendingUploadRecord>) {
        return { ...input };
    }
}

export const pendingUploadMapper = new PendingUploadMapper();
