import {
    BRANCH_FILE_STATUSES,
    type BranchChangedFile,
    type BranchChangesSummary,
} from "@repo/kanban-contract";
import type { AllOptional } from "@repo/shared/utils";
import { normalizeFirestoreInstant } from "@repo/shared/utils";
import { z } from "zod";
import Mapper from "./Mapper";

export const CARD_BRANCH_CHANGES_TABLE = "cardBranchChanges";

export type CardBranchChangesFirestoreRow = Record<string, unknown> & {
    id: string;
};

/** The changes read for one card; the document id is the card id. */
export type CardBranchChangesRecord = BranchChangesSummary & {
    id: string;
    boardId: string;
    cardId: string;
    /** What was asked of GitHub: the branch name without a pull request, the sha with one. */
    head: string;
    etag: string | null;
    source: "compare" | "pull_request";
    createdAt: string;
    updatedAt: string;
    deletedAt: string | null;
};

const PERSISTED_KEYS = [
    "boardId",
    "cardId",
    "base",
    "head",
    "headSha",
    "etag",
    "source",
    "additions",
    "deletions",
    "changedFiles",
    "totalsExact",
    "truncated",
    "files",
] as const;

const storedFileSchema = z.object({
    path: z.string(),
    previousPath: z.string().nullable().catch(null),
    status: z.enum(BRANCH_FILE_STATUSES),
    additions: z.number().catch(0),
    deletions: z.number().catch(0),
});

const count = (value: unknown): number =>
    typeof value === "number" && Number.isFinite(value) ? value : 0;

function readFiles(value: unknown): BranchChangedFile[] {
    if (!Array.isArray(value)) {
        return [];
    }
    return value.flatMap((item) => {
        const parsed = storedFileSchema.safeParse(item);
        return parsed.success ? [parsed.data] : [];
    });
}

class CardBranchChangesMapper extends Mapper<
    CardBranchChangesFirestoreRow,
    CardBranchChangesRecord
> {
    toDTO(row: CardBranchChangesFirestoreRow): CardBranchChangesRecord {
        return {
            id: row.id,
            boardId: String(row.boardId ?? ""),
            cardId: String(row.cardId ?? row.id),
            base: String(row.base ?? ""),
            head: String(row.head ?? ""),
            headSha: String(row.headSha ?? ""),
            etag: typeof row.etag === "string" ? row.etag : null,
            source: row.source === "pull_request" ? "pull_request" : "compare",
            additions: count(row.additions),
            deletions: count(row.deletions),
            changedFiles: count(row.changedFiles),
            totalsExact: row.totalsExact !== false,
            truncated: row.truncated === true,
            files: readFiles(row.files),
            createdAt: normalizeFirestoreInstant(row.createdAt),
            updatedAt: normalizeFirestoreInstant(row.updatedAt),
            deletedAt:
                row.deletedAt == null
                    ? null
                    : normalizeFirestoreInstant(row.deletedAt),
        };
    }

    toPersistence(
        input: AllOptional<CardBranchChangesRecord> | Record<string, unknown>
    ): AllOptional<Record<string, unknown>> {
        const source = input as Record<string, unknown>;
        const out: Record<string, unknown> = {};
        for (const key of PERSISTED_KEYS) {
            if (source[key] !== undefined) {
                out[key] = source[key];
            }
        }
        return out as AllOptional<Record<string, unknown>>;
    }
}

export const cardBranchChangesMapper = new CardBranchChangesMapper();
