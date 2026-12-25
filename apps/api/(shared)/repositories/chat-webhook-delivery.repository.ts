import type { ChatWebhookEvent } from "@repo/sdk/src/types";
import db from "../infra/database";
import { isAlreadyExistsError } from "../infra/firestore-errors";
import { NOTIFICATION_RETENTION_DAYS } from "../lib/notifications";
import { isUsableDocumentId } from "../lib/pagination";
import { BaseRepository } from "./base.repository";

const CHAT_WEBHOOK_DELIVERY_TABLE = "chatWebhookDelivery";
const MS_PER_DAY = 86_400_000;

export type ChatWebhookDeliveryRecord = { id: string; boardId: string };

/** What already went to a board's chat channel, so a replay sends nothing twice. */
class ChatWebhookDeliveryRepository extends BaseRepository<ChatWebhookDeliveryRecord> {
    constructor() {
        super(db, CHAT_WEBHOOK_DELIVERY_TABLE);
    }

    /** `skipped` is an id Firestore refuses: nothing would keep that message from repeating. */
    async markSent(input: {
        boardId: string;
        type: ChatWebhookEvent;
        dedupeKey: string;
        now: Date;
    }): Promise<"created" | "duplicate" | "skipped"> {
        const { boardId, type, dedupeKey, now } = input;
        const id = `${boardId}_${type}_${dedupeKey}`;
        if (!isUsableDocumentId(id)) {
            return "skipped";
        }
        try {
            await this.db
                .collection(this.table)
                .doc(id)
                .create({
                    boardId,
                    type,
                    expiresAt: new Date(
                        now.getTime() + NOTIFICATION_RETENTION_DAYS * MS_PER_DAY
                    ),
                    createdAt: now,
                    updatedAt: now,
                    deletedAt: null,
                });
            return "created";
        } catch (error) {
            if (isAlreadyExistsError(error)) {
                return "duplicate";
            }
            throw error;
        }
    }
}

export const chatWebhookDeliveryRepository =
    new ChatWebhookDeliveryRepository();
