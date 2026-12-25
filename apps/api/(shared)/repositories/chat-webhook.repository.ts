import type { ChatWebhookChange } from "@repo/kanban-contract";
import type {
    ChatWebhookErrorDTO,
    ChatWebhookEvent,
} from "@repo/sdk/src/types";
import type { DocumentSnapshot } from "firebase-admin/firestore";
import { sealSecret } from "@/(shared)/lib/credentials/secret-box";
import { isUsableDocumentId } from "@/(shared)/lib/pagination";
import db from "../infra/database";
import {
    CHAT_WEBHOOK_TABLE,
    type ChatWebhookRecord,
    chatWebhookAad,
    chatWebhookMapper,
} from "../mappers/chat-webhook.mapper";
import { toSealedSecret } from "../mappers/credential.mapper";
import { BaseRepository } from "./base.repository";

type SavedWebhook = {
    webhook: ChatWebhookRecord;
    /** `null` when nothing changed. */
    change: ChatWebhookChange | null;
};

function liveRow(snapshot: DocumentSnapshot): Record<string, unknown> | null {
    const data = snapshot.data();
    if (!(snapshot.exists && data) || data.deletedAt != null) {
        return null;
    }
    return data;
}

const sameEvents = (a: ChatWebhookEvent[], b: ChatWebhookEvent[]): boolean =>
    a.length === b.length && a.every((event) => b.includes(event));

/** At most one chat webhook per board, so the document id is the board id. */
class ChatWebhookRepository extends BaseRepository<ChatWebhookRecord> {
    constructor() {
        super(db, CHAT_WEBHOOK_TABLE, chatWebhookMapper);
    }

    private ref(boardId: string) {
        return this.db.collection(this.table).doc(boardId);
    }

    async findWithSealed(
        boardId: string
    ): Promise<{ webhook: ChatWebhookRecord; sealed: string } | null> {
        if (!isUsableDocumentId(boardId)) {
            return null;
        }
        const data = liveRow(await this.ref(boardId).get());
        const sealed = data && toSealedSecret(data);
        return data && sealed
            ? { webhook: this.toDTO(boardId, data), sealed }
            : null;
    }

    /** Without `url` the saved one stays; `null` when there is none to keep. */
    async save(input: {
        boardId: string;
        events: ChatWebhookEvent[];
        url: { value: string; key: Buffer } | null;
        now: Date;
    }): Promise<SavedWebhook | null> {
        const { boardId, events, url, now } = input;
        const ref = this.ref(boardId);
        return await this.db.runTransaction(async (transaction) => {
            const snapshot = await transaction.get(ref);
            const current = liveRow(snapshot);
            if (url === null) {
                if (!(current && toSealedSecret(current))) {
                    return null;
                }
                const webhook = this.toDTO(boardId, current);
                if (sameEvents(webhook.events, events)) {
                    return { webhook, change: null };
                }
                transaction.update(ref, { events, updatedAt: now });
                return {
                    webhook: this.toDTO(boardId, {
                        ...current,
                        events,
                        updatedAt: now,
                    }),
                    change: "events" as const,
                };
            }
            const document = {
                boardId,
                sealed: sealSecret(url.key, url.value, chatWebhookAad(boardId)),
                events,
                lastError: null,
                createdAt: snapshot.data()?.createdAt ?? now,
                updatedAt: now,
                deletedAt: null,
            };
            transaction.set(ref, document);
            return {
                webhook: this.toDTO(boardId, document),
                change: current ? ("replaced" as const) : ("created" as const),
            };
        });
    }

    /** Soft delete that also drops the sealed URL; `false` when the board has no webhook. */
    async remove(boardId: string, now: Date): Promise<boolean> {
        if (!isUsableDocumentId(boardId)) {
            return false;
        }
        const ref = this.ref(boardId);
        return await this.db.runTransaction(async (transaction) => {
            if (liveRow(await transaction.get(ref)) === null) {
                return false;
            }
            transaction.update(ref, {
                sealed: null,
                lastError: null,
                deletedAt: now,
                updatedAt: now,
            });
            return true;
        });
    }

    /**
     * Keeps or clears the last error. `sealed` is the URL the send used: one that started
     * before the URL was replaced says nothing about the new one.
     */
    async recordDelivery(input: {
        boardId: string;
        sealed: string;
        failure: Omit<ChatWebhookErrorDTO, "at"> | null;
        now: Date;
    }): Promise<void> {
        const { boardId, sealed, failure, now } = input;
        const ref = this.ref(boardId);
        await this.db.runTransaction(async (transaction) => {
            const data = liveRow(await transaction.get(ref));
            if (data?.sealed !== sealed) {
                return;
            }
            if (failure === null && data.lastError == null) {
                return;
            }
            transaction.update(ref, {
                lastError: failure && {
                    at: now,
                    reason: failure.reason,
                    status: failure.status,
                },
                updatedAt: now,
            });
        });
    }
}

export const chatWebhookRepository = new ChatWebhookRepository();
