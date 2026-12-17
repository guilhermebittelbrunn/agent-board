import { globalTranslations } from "@repo/internationalization/translations/global";
import { resolveLocale } from "@repo/internationalization/utils";
import {
    PUSH_NOTIFICATION_TYPES,
    type PushNotificationType,
} from "@repo/sdk/src/types";
import { logEvent } from "@repo/shared/utils/helpers/log";
import { pushReplyTokenRepository } from "../repositories/push-reply-token.repository";
import { pushSubscriptionRepository } from "../repositories/push-subscription.repository";
import {
    type EmitNotificationInput,
    notificationDocumentId,
} from "./notifications";
import { type WebPushVariables, webPushKeys } from "./web-push/web-push-config";
import { sendWebPush } from "./web-push/web-push-send";

const QUESTION_PREVIEW_MAX = 160;

/** What a push needs to offer "accept the recommendation" for one question. */
export type PushReplyOffer = {
    boardId: string;
    cardId: string;
    questionEventId: string;
    option: number;
    label: string;
    question: string;
};

type PushInput = EmitNotificationInput & { reply?: PushReplyOffer };

type PushReplyMessage = {
    token: string;
    action: string;
    doneTitle: string;
    doneBody: string;
    failedTitle: string;
    failedBody: string;
};

type PushMessage = {
    id: string;
    title: string;
    body: string;
    url: string;
    reply?: PushReplyMessage;
};

/**
 * Reads `process.env` instead of `@/env`: every producer of notices imports this module, and
 * validating the whole environment on import would break each of them in a script or a test.
 */
const processVariables = (): WebPushVariables => ({
    WEB_PUSH_VAPID_PRIVATE_KEY: process.env.WEB_PUSH_VAPID_PRIVATE_KEY,
    WEB_PUSH_SUBJECT: process.env.WEB_PUSH_SUBJECT,
    NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL,
});

const isPushType = (
    type: EmitNotificationInput["type"]
): type is PushNotificationType =>
    (PUSH_NOTIFICATION_TYPES as readonly string[]).includes(type);

const textParam = (
    params: EmitNotificationInput["params"],
    key: string
): string | null => {
    const value = params[key];
    return typeof value === "string" && value !== "" ? value : null;
};

function interpolate(
    template: string,
    params: EmitNotificationInput["params"]
): string {
    return template.replace(/\{(\w+)\}/g, (placeholder, key: string) =>
        Object.hasOwn(params, key) && params[key] !== null
            ? String(params[key])
            : placeholder
    );
}

function pushMessageFor(
    input: EmitNotificationInput & { type: PushNotificationType },
    now: Date
): PushMessage {
    const locale = resolveLocale(null);
    const copy = globalTranslations[locale].apps.app.shared.notifications;
    const params = {
        ...input.params,
        stageTitle: textParam(input.params, "stageTitle") ?? copy.unknownStage,
    };
    const boardId = textParam(params, "boardId");
    const cardSlug = textParam(params, "cardSlug");
    const board = boardId ? `/boards/${encodeURIComponent(boardId)}` : "";
    const path = cardSlug
        ? `${board}/cards/${encodeURIComponent(cardSlug)}`
        : board;
    return {
        id:
            notificationDocumentId(input) ??
            `${input.type}_${input.userId}_${now.getTime()}`,
        title: interpolate(copy.types[input.type].title, params),
        body: interpolate(copy.types[input.type].body, params),
        url: `/${locale}${path}`,
    };
}

const preview = (text: string): string =>
    text.length > QUESTION_PREVIEW_MAX
        ? `${text.slice(0, QUESTION_PREVIEW_MAX - 1).trimEnd()}…`
        : text;

/**
 * Adds the reply button to a message when the recipient has a device to press it on. A token
 * that cannot be stored leaves the message as it was: the push still opens the card.
 */
async function withReply(
    message: PushMessage,
    input: PushInput,
    hasDevice: boolean,
    now: Date
): Promise<PushMessage> {
    const { reply } = input;
    if (!(reply && hasDevice)) {
        return message;
    }
    try {
        const token = await pushReplyTokenRepository.issue(
            {
                userId: input.userId,
                boardId: reply.boardId,
                cardId: reply.cardId,
                questionEventId: reply.questionEventId,
                option: reply.option,
            },
            now
        );
        const copy =
            globalTranslations[resolveLocale(null)].apps.app.shared
                .notifications.reply;
        const params = {
            ...input.params,
            question: preview(reply.question),
            optionLabel: reply.label,
        };
        return {
            ...message,
            body: interpolate(copy.body, params),
            reply: {
                token,
                action: copy.action,
                doneTitle: copy.doneTitle,
                doneBody: interpolate(copy.doneBody, params),
                failedTitle: copy.failedTitle,
                failedBody: copy.failedBody,
            },
        };
    } catch (error) {
        logEvent("push", "reply-token-failed", {
            reason: error instanceof Error ? error.name : "unknown",
        });
        return message;
    }
}

/**
 * Sends the notices just written to every device of their recipients. Runs after the
 * response, so it answers nothing and throws nothing: a failure is logged by name.
 */
export async function pushNotifications(
    written: PushInput[],
    now: Date
): Promise<void> {
    try {
        const keys = webPushKeys(processVariables());
        const pushable = written.filter(
            (
                input
            ): input is PushInput & {
                type: PushNotificationType;
            } => isPushType(input.type)
        );
        if (keys === null || pushable.length === 0) {
            return;
        }

        const subscriptions = await pushSubscriptionRepository.listByUsers([
            ...new Set(pushable.map((input) => input.userId)),
        ]);
        const stale = subscriptions.filter(
            (subscription) => subscription.vapidPublicKey !== keys.publicKey
        );
        const live = subscriptions.filter(
            (subscription) => subscription.vapidPublicKey === keys.publicKey
        );
        const messages = await Promise.all(
            pushable.map(async (input) => {
                const devices = live.filter(
                    (subscription) => subscription.userId === input.userId
                );
                const message = await withReply(
                    pushMessageFor(input, now),
                    input,
                    devices.length > 0,
                    now
                );
                return { devices, payload: JSON.stringify(message) };
            })
        );
        const sends = messages.flatMap(({ devices, payload }) =>
            devices.map(async (subscription) => ({
                id: subscription.id,
                delivery: await sendWebPush(subscription, payload, keys, now),
            }))
        );
        const settled = await Promise.allSettled(sends);
        const results = settled.flatMap((result) =>
            result.status === "fulfilled" ? [result.value] : []
        );
        const goneAfterSend = results
            .filter((result) => result.delivery === "gone")
            .map((result) => result.id);
        const gone = [
            ...new Set([
                ...stale.map((subscription) => subscription.id),
                ...goneAfterSend,
            ]),
        ];
        if (gone.length > 0) {
            await pushSubscriptionRepository.deleteMany(gone);
        }
        const delivered = results.filter(
            (result) => result.delivery === "delivered"
        ).length;
        logEvent("push", "sent", {
            delivered,
            gone: gone.length,
            failed: settled.length - delivered - goneAfterSend.length,
        });
    } catch (error) {
        logEvent("push", "send-failed", {
            reason: error instanceof Error ? error.name : "unknown",
        });
    }
}
