import { describe, expect, it } from "vitest";
import {
    DISCORD_WEBHOOK_HOSTS,
    discordWebhookUrlSchema,
    normalizeDiscordWebhookUrl,
} from "../src/chatWebhook";

const PATH = "/api/webhooks/123/fake-token_1.x~y";

const OVER_THE_LIMIT = 300;

describe("normalizeDiscordWebhookUrl", () => {
    it.each(DISCORD_WEBHOOK_HOSTS)("accepts %s", (host) => {
        expect(normalizeDiscordWebhookUrl(`  https://${host}${PATH} `)).toBe(
            `https://${host}${PATH}`
        );
    });

    it.each([
        `http://discord.com${PATH}`,
        `https://exemplo.com${PATH}`,
        `https://discord.com.exemplo.com${PATH}`,
        `https://evil-discord.com${PATH}`,
        `https://discord.com:8443${PATH}`,
        `https://user@discord.com${PATH}`,
        `https://discord.com${PATH}?thread_id=1`,
        `https://discord.com${PATH}#x`,
        `https://discord.com${PATH}/slack`,
        "https://discord.com/api/webhooks/123",
        "https://discord.com/api/webhooks/123/..",
        `https://discord.com${PATH} x`,
        `https://discord.com/api/webhooks/1/${"a".repeat(OVER_THE_LIMIT)}`,
        "nada",
    ])("refuses %s", (value) => {
        expect(normalizeDiscordWebhookUrl(value)).toBeNull();
        expect(discordWebhookUrlSchema.safeParse(value).success).toBe(false);
    });
});
