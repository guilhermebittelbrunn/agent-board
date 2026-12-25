import { normalizeDiscordWebhookUrl } from "@repo/kanban-contract";
import type {
    ChatWebhookEvent,
    ChatWebhookFailureReason,
} from "@repo/sdk/src/types";
import { logEvent } from "@repo/shared/utils/helpers/log";
import { credentialsKey } from "@/(shared)/lib/credentials/credentials-key";
import { openSecret } from "@/(shared)/lib/credentials/secret-box";
import { chatWebhookAad } from "@/(shared)/mappers/chat-webhook.mapper";
import { chatWebhookRepository } from "@/(shared)/repositories/chat-webhook.repository";
import { chatWebhookDeliveryRepository } from "@/(shared)/repositories/chat-webhook-delivery.repository";
import { type ChatNotice, chatMessage } from "./chat-message";
import { sendDiscordMessage } from "./discord-send";

export type ChatDelivery =
    | { ok: true }
    | { ok: false; reason: ChatWebhookFailureReason; status: number | null };

/** The saved URL, checked again after it is opened; `null` when the key no longer opens it. */
function openChatUrl(
    boardId: string,
    sealed: string,
    key: Buffer
): string | null {
    const opened = openSecret(key, sealed, chatWebhookAad(boardId));
    return opened === null ? null : normalizeDiscordWebhookUrl(opened);
}

const unreadable: ChatDelivery = {
    ok: false,
    reason: "secret_unreadable",
    status: null,
};

/** One message on the saved webhook; recording the result is the caller's. */
export async function deliverToChat(
    boardId: string,
    sealed: string,
    key: Buffer,
    content: string
): Promise<ChatDelivery> {
    const url = openChatUrl(boardId, sealed, key);
    return url === null ? unreadable : await sendDiscordMessage(url, content);
}

type WantedNotice = ChatNotice & { type: ChatWebhookEvent };

const isWanted =
    (events: ChatWebhookEvent[]) =>
    (notice: ChatNotice): notice is WantedNotice =>
        (events as string[]).includes(notice.type);

// Reads `process.env` instead of `@/env`: every producer of notices imports this module, and
// validating the whole environment on import would break each of them in a script or a test.
async function send(
    boardId: string,
    notices: ChatNotice[],
    now: Date
): Promise<void> {
    const found = await chatWebhookRepository.findWithSealed(boardId);
    if (found === null) {
        return;
    }
    const wanted = notices.filter(isWanted(found.webhook.events));
    if (wanted.length === 0) {
        return;
    }
    const key = credentialsKey({
        CREDENTIALS_ENCRYPTION_KEY: process.env.CREDENTIALS_ENCRYPTION_KEY,
    });
    if (key === null) {
        logEvent("notifications", "chat-key-missing", { boardId });
        return;
    }
    const record = (result: ChatDelivery) =>
        chatWebhookRepository.recordDelivery({
            boardId,
            sealed: found.sealed,
            failure: result.ok
                ? null
                : { reason: result.reason, status: result.status },
            now,
        });
    const url = openChatUrl(boardId, found.sealed, key);
    if (url === null) {
        await record(unreadable);
        return;
    }
    let last: ChatDelivery | null = null;
    for (const notice of wanted) {
        const { type, dedupeKey } = notice;
        const marked = await chatWebhookDeliveryRepository.markSent({
            boardId,
            type,
            dedupeKey,
            now,
        });
        if (marked !== "created") {
            continue;
        }
        last = await sendDiscordMessage(
            url,
            chatMessage(notice, process.env.NEXT_PUBLIC_APP_URL)
        );
        if (!last.ok) {
            logEvent("notifications", "chat-send-failed", {
                boardId,
                type,
                reason: last.reason,
                status: last.status,
            });
        }
    }
    if (last !== null) {
        await record(last);
    }
}

/** The board's channel is a side effect: it never throws. */
export async function sendChatNotices(
    boardId: string,
    notices: ChatNotice[],
    now: Date
): Promise<void> {
    try {
        await send(boardId, notices, now);
    } catch (error) {
        logEvent("notifications", "chat-notices-failed", {
            boardId,
            reason: error instanceof Error ? error.name : "unknown",
        });
    }
}
