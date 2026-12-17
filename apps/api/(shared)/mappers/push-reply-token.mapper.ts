import type { AllOptional } from "@repo/shared/utils";
import { normalizeFirestoreInstant } from "@repo/shared/utils";
import Mapper from "./Mapper";

export const PUSH_REPLY_TOKEN_TABLE = "pushReplyToken";

export type PushReplyTokenFirestoreRow = Record<string, unknown> & {
    id: string;
};

/** Internal to the API: carries the hash of the secret, so it never goes into a response or a log. */
export type PushReplyTokenRecord = {
    id: string;
    userId: string;
    boardId: string;
    cardId: string;
    questionEventId: string;
    option: number;
    secretHash: string;
    expiresAt: string;
    usedAt: string | null;
    createdAt: string;
    updatedAt: string;
};

const INSTANT_KEYS = new Set<keyof PushReplyTokenRecord>([
    "expiresAt",
    "usedAt",
    "createdAt",
    "updatedAt",
]);

const PERSISTED_KEYS: (keyof PushReplyTokenRecord)[] = [
    "userId",
    "boardId",
    "cardId",
    "questionEventId",
    "option",
    "secretHash",
    "expiresAt",
    "usedAt",
    "createdAt",
    "updatedAt",
];

class PushReplyTokenMapper extends Mapper<
    PushReplyTokenFirestoreRow,
    PushReplyTokenRecord
> {
    toDTO(row: PushReplyTokenFirestoreRow): PushReplyTokenRecord {
        return {
            id: row.id,
            userId: String(row.userId ?? ""),
            boardId: String(row.boardId ?? ""),
            cardId: String(row.cardId ?? ""),
            questionEventId: String(row.questionEventId ?? ""),
            option: Number(row.option ?? 0),
            secretHash: String(row.secretHash ?? ""),
            expiresAt: normalizeFirestoreInstant(row.expiresAt),
            usedAt:
                row.usedAt == null
                    ? null
                    : normalizeFirestoreInstant(row.usedAt),
            createdAt: normalizeFirestoreInstant(row.createdAt),
            updatedAt: normalizeFirestoreInstant(row.updatedAt),
        };
    }

    toPersistence(
        input: AllOptional<PushReplyTokenRecord>
    ): AllOptional<Record<string, unknown>> {
        const out: Record<string, unknown> = {};
        for (const key of PERSISTED_KEYS) {
            const value = input[key];
            if (value === undefined) {
                continue;
            }
            // The TTL policy only reaches Timestamp fields, so instants are stored as dates.
            out[key] =
                INSTANT_KEYS.has(key) && typeof value === "string"
                    ? new Date(value)
                    : value;
        }
        return out as AllOptional<Record<string, unknown>>;
    }
}

export const pushReplyTokenMapper = new PushReplyTokenMapper();
