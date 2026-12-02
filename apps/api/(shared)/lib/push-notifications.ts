import { globalTranslations } from "@repo/internationalization/translations/global";
import { resolveLocale } from "@repo/internationalization/utils";
import {
    PUSH_NOTIFICATION_TYPES,
    type PushNotificationType,
} from "@repo/sdk/src/types";
import { logEvent } from "@repo/shared/utils/helpers/log";
import { pushSubscriptionRepository } from "../repositories/push-subscription.repository";
import {
    type EmitNotificationInput,
    notificationDocumentId,
} from "./notifications";
import { type WebPushVariables, webPushKeys } from "./web-push/web-push-config";
import { sendWebPush } from "./web-push/web-push-send";

type PushMessage = { id: string; title: string; body: string; url: string };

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

/**
 * Sends the notices just written to every device of their recipients. Runs after the
 * response, so it answers nothing and throws nothing: a failure is logged by name.
 */
export async function pushNotifications(
    written: EmitNotificationInput[],
    now: Date
): Promise<void> {
    try {
        const keys = webPushKeys(processVariables());
        const pushable = written.filter(
            (
                input
            ): input is EmitNotificationInput & {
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
        const sends = pushable.flatMap((input) => {
            const payload = JSON.stringify(pushMessageFor(input, now));
            return subscriptions
                .filter(
                    (subscription) =>
                        subscription.userId === input.userId &&
                        subscription.vapidPublicKey === keys.publicKey
                )
                .map(async (subscription) => ({
                    id: subscription.id,
                    delivery: await sendWebPush(
                        subscription,
                        payload,
                        keys,
                        now
                    ),
                }));
        });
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
