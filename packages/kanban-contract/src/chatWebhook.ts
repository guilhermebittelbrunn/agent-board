import { z } from "zod";

export const DISCORD_WEBHOOK_HOSTS = [
    "discord.com",
    "discordapp.com",
    "ptb.discord.com",
    "canary.discord.com",
] as const;

const MAX_URL_LENGTH = 300;
const WEBHOOK_PATH = /^\/api\/webhooks\/[\w-]+\/[\w.~-]+$/;
const WHITESPACE = /\s/;

// The API POSTs to this URL, so any other host would let a member aim the server anywhere.
export function normalizeDiscordWebhookUrl(value: string): string | null {
    const trimmed = value.trim();
    if (trimmed.length > MAX_URL_LENGTH || WHITESPACE.test(trimmed)) {
        return null;
    }
    let url: URL;
    try {
        url = new URL(trimmed);
    } catch {
        return null;
    }
    const accepted =
        url.protocol === "https:" &&
        url.username === "" &&
        url.password === "" &&
        url.port === "" &&
        url.search === "" &&
        url.hash === "" &&
        (DISCORD_WEBHOOK_HOSTS as readonly string[]).includes(url.hostname) &&
        WEBHOOK_PATH.test(url.pathname);
    return accepted ? `https://${url.hostname}${url.pathname}` : null;
}

export const discordWebhookUrlSchema = z.string().transform((value, ctx) => {
    const url = normalizeDiscordWebhookUrl(value);
    if (url === null) {
        ctx.addIssue({ code: "custom", message: "invalid" });
        return z.NEVER;
    }
    return url;
});
