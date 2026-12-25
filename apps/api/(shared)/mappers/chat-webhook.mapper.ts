import {
    type BoardChatWebhookDTO,
    CHAT_WEBHOOK_EVENTS,
    CHAT_WEBHOOK_FAILURE_REASONS,
    type ChatWebhookErrorDTO,
    type ChatWebhookEvent,
    DEFAULT_CHAT_WEBHOOK_EVENTS,
} from "@repo/sdk/src/types";
import type { AllOptional } from "@repo/shared/utils";
import { normalizeFirestoreInstant } from "@repo/shared/utils";
import Mapper from "./Mapper";

export const CHAT_WEBHOOK_TABLE = "chatWebhook";

export type ChatWebhookFirestoreRow = Record<string, unknown> & { id: string };

/** The sealed URL is read apart (`toSealedSecret`), so it never travels into a log or a DTO. */
export type ChatWebhookRecord = {
    id: string;
    boardId: string;
    events: ChatWebhookEvent[];
    lastError: ChatWebhookErrorDTO | null;
    createdAt: string;
    updatedAt: string;
    deletedAt: string | null;
};

export const chatWebhookAad = (boardId: string): string =>
    `chatWebhook:${boardId}`;

function toEvents(value: unknown): ChatWebhookEvent[] {
    const stored: unknown[] = Array.isArray(value) ? value : [];
    return CHAT_WEBHOOK_EVENTS.filter((event) => stored.includes(event));
}

function toLastError(value: unknown): ChatWebhookErrorDTO | null {
    if (value === null || typeof value !== "object") {
        return null;
    }
    const stored = value as Record<string, unknown>;
    const reason = CHAT_WEBHOOK_FAILURE_REASONS.find(
        (candidate) => candidate === stored.reason
    );
    if (reason === undefined) {
        return null;
    }
    return {
        at: normalizeFirestoreInstant(stored.at),
        reason,
        status: typeof stored.status === "number" ? stored.status : null,
    };
}

class ChatWebhookMapper extends Mapper<
    ChatWebhookFirestoreRow,
    ChatWebhookRecord
> {
    toDTO(row: ChatWebhookFirestoreRow): ChatWebhookRecord {
        return {
            id: row.id,
            boardId: String(row.boardId ?? ""),
            events: toEvents(row.events),
            lastError: toLastError(row.lastError),
            createdAt: normalizeFirestoreInstant(row.createdAt),
            updatedAt: normalizeFirestoreInstant(row.updatedAt),
            deletedAt:
                row.deletedAt == null
                    ? null
                    : normalizeFirestoreInstant(row.deletedAt),
        };
    }

    toPersistence(
        input: AllOptional<ChatWebhookRecord> | Record<string, unknown>
    ): AllOptional<Record<string, unknown>> {
        const { id: _id, ...rest } = input as Record<string, unknown>;
        return rest as AllOptional<Record<string, unknown>>;
    }
}

export const chatWebhookMapper = new ChatWebhookMapper();

export function toBoardChatWebhookDTO(
    webhook: ChatWebhookRecord | null,
    encryptionEnabled: boolean
): BoardChatWebhookDTO {
    return {
        encryptionEnabled,
        configured: webhook !== null,
        events: webhook?.events ?? [...DEFAULT_CHAT_WEBHOOK_EVENTS],
        lastError: webhook?.lastError ?? null,
    };
}
