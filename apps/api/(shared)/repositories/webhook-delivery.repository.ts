import db from "../infra/database";
import { isAlreadyExistsError } from "../infra/firestore-errors";
import { isUsableDocumentId } from "../lib/pagination";
import { BaseRepository } from "./base.repository";

const WEBHOOK_DELIVERY_TABLE = "webhookDelivery";
const MS_PER_DAY = 86_400_000;

/** GitHub only redelivers the last 3 days, so a week covers any manual retry. */
export const WEBHOOK_DELIVERY_RETENTION_DAYS = 7;

export type WebhookDeliveryRecord = { id: string; event: string };

export type MarkProcessedResult = "created" | "duplicate" | "skipped";

class WebhookDeliveryRepository extends BaseRepository<WebhookDeliveryRecord> {
    constructor() {
        super(db, WEBHOOK_DELIVERY_TABLE);
    }

    async isProcessed(id: string): Promise<boolean> {
        return (await this.findById(id)) !== null;
    }

    async markProcessed(input: {
        id: string;
        event: string;
        now: Date;
    }): Promise<MarkProcessedResult> {
        if (!isUsableDocumentId(input.id)) {
            return "skipped";
        }
        try {
            await this.db
                .collection(this.table)
                .doc(input.id)
                .create({
                    event: input.event,
                    expiresAt: new Date(
                        input.now.getTime() +
                            WEBHOOK_DELIVERY_RETENTION_DAYS * MS_PER_DAY
                    ),
                    createdAt: input.now,
                    updatedAt: input.now,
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

export const webhookDeliveryRepository = new WebhookDeliveryRepository();
