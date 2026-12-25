import { globalTranslations } from "@repo/internationalization/translations/global";
import { DEFAULT_CHAT_WEBHOOK_EVENTS } from "@repo/sdk/src/types";
import { describe, expect, it } from "vitest";
import {
    buildChatWebhookFormSchema,
    chatWebhookFormValues,
    toChatWebhookRequest,
} from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(validations)/chatWebhookSchema";

const dictionary = globalTranslations["pt-br"];
const chatCopy = dictionary.apps.app.pages.common.boards.settings.chatWebhook;
const URL_WITH_TOKEN = "https://discord.com/api/webhooks/1/fake-token";

const values = (url: string, events = DEFAULT_CHAT_WEBHOOK_EVENTS) => ({
    ...chatWebhookFormValues(events),
    url,
});

const messageOf = (configured: boolean, input: ReturnType<typeof values>) =>
    buildChatWebhookFormSchema(dictionary, configured).safeParse(input).error
        ?.issues[0]?.message;

describe("chat webhook form", () => {
    it("asks for the URL only while none is saved", () => {
        expect(messageOf(false, values("  "))).toBe(chatCopy.urlRequired);
        expect(messageOf(true, values(""))).toBeUndefined();
    });

    it("refuses a URL that is not a Discord webhook, saved or not", () => {
        const other = values("https://exemplo.com/api/webhooks/1/abc");

        expect(messageOf(false, other)).toBe(chatCopy.urlInvalid);
        expect(messageOf(true, other)).toBe(chatCopy.urlInvalid);
    });

    it("needs one event", () => {
        expect(messageOf(false, values(URL_WITH_TOKEN, []))).toBe(
            chatCopy.eventsRequired
        );
    });

    it("leaves a blank URL out of the request", () => {
        expect(toChatWebhookRequest(values("  "))).toEqual({
            events: [...DEFAULT_CHAT_WEBHOOK_EVENTS],
        });
        expect(toChatWebhookRequest(values(` ${URL_WITH_TOKEN} `)).url).toBe(
            URL_WITH_TOKEN
        );
    });
});
