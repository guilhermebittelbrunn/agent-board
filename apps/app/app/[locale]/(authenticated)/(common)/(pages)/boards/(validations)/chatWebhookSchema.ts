import type { globalTranslations } from "@repo/internationalization/translations/global";
import { normalizeDiscordWebhookUrl } from "@repo/kanban-contract";
import {
    CHAT_WEBHOOK_EVENTS,
    type ChatWebhookEvent,
    type SaveBoardChatWebhookRequest,
} from "@repo/sdk/src/types";
import { z } from "zod";

type Dictionary = (typeof globalTranslations)[keyof typeof globalTranslations];

export type ChatWebhookFormValues = {
    url: string;
    events: Record<ChatWebhookEvent, boolean>;
};

/** With a webhook saved, a blank URL keeps it. */
export function buildChatWebhookFormSchema(
    dictionary: Dictionary,
    configured: boolean
) {
    const chatCopy =
        dictionary.apps.app.pages.common.boards.settings.chatWebhook;

    return z.object({
        url: z
            .string()
            .trim()
            .superRefine((value, context) => {
                if (value === "") {
                    if (!configured) {
                        context.addIssue({
                            code: "custom",
                            message: chatCopy.urlRequired,
                        });
                    }
                    return;
                }
                if (normalizeDiscordWebhookUrl(value) === null) {
                    context.addIssue({
                        code: "custom",
                        message: chatCopy.urlInvalid,
                    });
                }
            }),
        events: z
            .record(z.enum(CHAT_WEBHOOK_EVENTS), z.boolean())
            .refine((events) => Object.values(events).some(Boolean), {
                message: chatCopy.eventsRequired,
            }),
    });
}

export function chatWebhookFormValues(
    events: readonly ChatWebhookEvent[]
): ChatWebhookFormValues {
    return {
        url: "",
        events: Object.fromEntries(
            CHAT_WEBHOOK_EVENTS.map((event) => [event, events.includes(event)])
        ) as ChatWebhookFormValues["events"],
    };
}

export function toChatWebhookRequest(
    values: ChatWebhookFormValues
): SaveBoardChatWebhookRequest {
    const url = values.url.trim();
    return {
        ...(url ? { url } : {}),
        events: CHAT_WEBHOOK_EVENTS.filter((event) => values.events[event]),
    };
}
