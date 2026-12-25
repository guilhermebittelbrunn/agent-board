import { afterEach, describe, expect, it, vi } from "vitest";
import { sendDiscordMessage } from "@/(shared)/lib/chat-webhook/discord-send";

const SEND_TIMEOUT_MS = 5000;
const URL_WITH_TOKEN = "https://discord.com/api/webhooks/1/fake-token";

const fetchMock = vi.fn();
const ACCEPTED = 204;
const REDIRECT = 302;
const NOT_FOUND = 404;
const TOO_MANY = 429;
const NOT_A_SUCCESS = [REDIRECT, NOT_FOUND, TOO_MANY];
const answer = (status: number) =>
    fetchMock.mockResolvedValue(new Response(null, { status }));

afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    fetchMock.mockReset();
});

const send = () => {
    vi.stubGlobal("fetch", fetchMock);
    return sendDiscordMessage(URL_WITH_TOKEN, "oi");
};

describe("sendDiscordMessage", () => {
    it("posts the content with mentions off, without following redirects", async () => {
        answer(ACCEPTED);

        await expect(send()).resolves.toEqual({ ok: true });

        const [url, init] = fetchMock.mock.calls[0] ?? [];
        expect(url).toBe(`${URL_WITH_TOKEN}?wait=true`);
        expect(init).toMatchObject({
            method: "POST",
            redirect: "manual",
            headers: { "Content-Type": "application/json" },
        });
        expect(JSON.parse(init.body)).toEqual({
            content: "oi",
            allowed_mentions: { parse: [] },
        });
        expect(init.signal).toBeInstanceOf(AbortSignal);
    });

    it("gives Discord five seconds to answer", async () => {
        const timeout = vi.spyOn(AbortSignal, "timeout");
        answer(ACCEPTED);

        await send();

        expect(timeout).toHaveBeenCalledWith(SEND_TIMEOUT_MS);
    });

    it("takes any 2xx as accepted", async () => {
        fetchMock.mockResolvedValue(new Response("{}", { status: 200 }));

        await expect(send()).resolves.toEqual({ ok: true });
    });

    it.each(NOT_A_SUCCESS)("answers %s as a failure", async (status) => {
        answer(status);

        await expect(send()).resolves.toEqual({
            ok: false,
            reason: "http",
            status,
        });
    });

    it.each([
        ["TimeoutError", "timeout"],
        ["TypeError", "network"],
    ])("answers %s as %s without logging the URL", async (name, reason) => {
        const logs = [
            vi.spyOn(console, "log"),
            vi.spyOn(console, "warn"),
            vi.spyOn(console, "error"),
        ];
        fetchMock.mockRejectedValue(
            Object.assign(new Error(`failed: ${URL_WITH_TOKEN}`), { name })
        );

        await expect(send()).resolves.toEqual({
            ok: false,
            reason,
            status: null,
        });
        for (const log of logs) {
            expect(log).not.toHaveBeenCalled();
        }
    });
});
