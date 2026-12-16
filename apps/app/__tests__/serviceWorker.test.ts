// @vitest-environment node
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { ACCEPT_RECOMMENDATION_ACTION } from "@repo/kanban-contract";
import { describe, expect, it, vi } from "vitest";

const SCRIPT = readFileSync(path.resolve(__dirname, "../public/sw.js"), "utf8");
const REPLY_TIMEOUT_MS = 8000;
const ORIGIN = "https://painel.example.dev";
const OPAQUE_TOKEN = ["opaque", "reply", "value"].join("-");

type Listener = (event: Record<string, unknown>) => void;

function loadWorker(
    windows: {
        url: string;
        navigate: () => unknown;
        focus: () => unknown;
    }[] = [],
    fetchMock: (...args: unknown[]) => Promise<unknown> = () =>
        Promise.resolve({ ok: true })
) {
    const listeners = new Map<string, Listener>();
    const showNotification = vi.fn(() => Promise.resolve());
    const openWindow = vi.fn(() => Promise.resolve());
    const self = {
        location: new URL(`${ORIGIN}/sw.js`),
        registration: { showNotification },
        clients: {
            matchAll: vi.fn(() => Promise.resolve(windows)),
            openWindow,
        },
        addEventListener: (type: string, listener: Listener) => {
            listeners.set(type, listener);
        },
    };
    const fetch = vi.fn(fetchMock);
    vm.runInNewContext(SCRIPT, {
        self,
        URL,
        fetch,
        AbortController,
        setTimeout,
        clearTimeout,
    });
    return { listeners, showNotification, openWindow, fetch };
}

const pushEvent = (data: { json: () => unknown } | null) => {
    const waits: Promise<unknown>[] = [];
    return {
        event: {
            data,
            waitUntil: (work: Promise<unknown>) => waits.push(work),
        },
        settled: () => Promise.all(waits),
    };
};

const clickEvent = (
    url: string | undefined,
    extra: { action?: string; reply?: unknown } = {}
) => {
    const waits: Promise<unknown>[] = [];
    const close = vi.fn();
    return {
        event: {
            action: extra.action ?? "",
            notification: {
                close,
                tag: "waiting_input_r1_u1",
                data:
                    url === undefined ? undefined : { url, reply: extra.reply },
            },
            waitUntil: (work: Promise<unknown>) => waits.push(work),
        },
        close,
        settled: () => Promise.all(waits),
    };
};

describe("sw.js", () => {
    it("uses the same action id the contract defines for accepting the recommendation", async () => {
        const { listeners, showNotification } = loadWorker();
        const push = pushEvent({
            json: () => ({
                id: "waiting_input_r1_u1",
                title: "t",
                body: "b",
                url: "/pt-br/boards/b1/cards/login",
                reply: { token: OPAQUE_TOKEN, action: "Aceitar" },
            }),
        });

        listeners.get("push")?.(push.event);
        await push.settled();

        const options = showNotification.mock.calls[0] as unknown as [
            string,
            { actions?: { action: string }[] },
        ];
        expect(options[1].actions?.[0]?.action).toBe(
            ACCEPT_RECOMMENDATION_ACTION
        );
    });

    it("listens only to push and notificationclick", () => {
        const { listeners } = loadWorker();

        expect([...listeners.keys()].sort()).toEqual([
            "notificationclick",
            "push",
        ]);
    });

    it("shows the title, body, tag and URL the server sent", async () => {
        const { listeners, showNotification } = loadWorker();
        const push = pushEvent({
            json: () => ({
                id: "waiting_input_r1_u1",
                title: "O agente tem perguntas",
                body: "Login espera a sua resposta.",
                url: "/pt-br/boards/b1/cards/login",
            }),
        });

        listeners.get("push")?.(push.event);
        await push.settled();

        expect(showNotification).toHaveBeenCalledWith(
            "O agente tem perguntas",
            {
                body: "Login espera a sua resposta.",
                tag: "waiting_input_r1_u1",
                icon: "/apple-icon.png",
                data: { url: "/pt-br/boards/b1/cards/login" },
            }
        );
    });

    it("shows the host as the title, with no body, when the payload is unreadable or absent", async () => {
        for (const data of [
            {
                json: () => {
                    throw new SyntaxError("bad");
                },
            },
            null,
        ]) {
            const { listeners, showNotification } = loadWorker();
            const push = pushEvent(data);

            listeners.get("push")?.(push.event);
            await push.settled();

            expect(showNotification).toHaveBeenCalledWith(
                "painel.example.dev",
                expect.objectContaining({ body: "", data: { url: "/" } })
            );
        }
    });

    it("focuses an open window of the panel and sends it to the card", async () => {
        const navigate = vi.fn(() => Promise.resolve());
        const focus = vi.fn(() => Promise.resolve());
        const { listeners, openWindow } = loadWorker([
            { url: "https://other.dev/", navigate: vi.fn(), focus: vi.fn() },
            { url: `${ORIGIN}/pt-br/boards`, navigate, focus },
        ]);
        const click = clickEvent("/pt-br/boards/b1/cards/login");

        listeners.get("notificationclick")?.(click.event);
        await click.settled();

        expect(click.close).toHaveBeenCalled();
        expect(navigate).toHaveBeenCalledWith(
            `${ORIGIN}/pt-br/boards/b1/cards/login`
        );
        expect(focus).toHaveBeenCalled();
        expect(openWindow).not.toHaveBeenCalled();
    });

    it("opens a new window with the path, without focusing, when navigate rejects for a window the worker does not control", async () => {
        const navigate = vi.fn(() => Promise.reject(new TypeError("no")));
        const focus = vi.fn(() => Promise.resolve());
        const { listeners, openWindow } = loadWorker([
            { url: `${ORIGIN}/pt-br/boards`, navigate, focus },
        ]);
        const click = clickEvent("/pt-br/boards/b1/cards/login");

        listeners.get("notificationclick")?.(click.event);
        await click.settled();

        expect(navigate).toHaveBeenCalledWith(
            `${ORIGIN}/pt-br/boards/b1/cards/login`
        );
        expect(focus).not.toHaveBeenCalled();
        expect(openWindow).toHaveBeenCalledWith(
            `${ORIGIN}/pt-br/boards/b1/cards/login`
        );
    });

    it("focuses the window navigate returns instead of the original one", async () => {
        const returnedFocus = vi.fn(() => Promise.resolve());
        const originalFocus = vi.fn(() => Promise.resolve());
        const { listeners, openWindow } = loadWorker([
            {
                url: `${ORIGIN}/pt-br/boards`,
                navigate: () => Promise.resolve({ focus: returnedFocus }),
                focus: originalFocus,
            },
        ]);
        const click = clickEvent("/pt-br/boards/b1/cards/login");

        listeners.get("notificationclick")?.(click.event);
        await click.settled();

        expect(returnedFocus).toHaveBeenCalled();
        expect(originalFocus).not.toHaveBeenCalled();
        expect(openWindow).not.toHaveBeenCalled();
    });

    it("opens a new window when no window of the panel is open", async () => {
        const { listeners, openWindow } = loadWorker();
        const click = clickEvent("/pt-br/boards/b1/cards/login");

        listeners.get("notificationclick")?.(click.event);
        await click.settled();

        expect(openWindow).toHaveBeenCalledWith(
            `${ORIGIN}/pt-br/boards/b1/cards/login`
        );
    });

    it("ignores a URL of another origin", async () => {
        const { listeners, openWindow } = loadWorker();
        const click = clickEvent("https://evil.dev/phish");

        listeners.get("notificationclick")?.(click.event);
        await click.settled();

        expect(click.close).toHaveBeenCalled();
        expect(openWindow).not.toHaveBeenCalled();
    });

    describe("accept recommendation", () => {
        const CARD_URL = "/pt-br/boards/b1/cards/login";
        const REPLY = {
            token: OPAQUE_TOKEN,
            action: "Aceitar recomendação",
            doneTitle: "Resposta enviada",
            doneBody: 'Você aceitou "GitHub OAuth" em Login.',
            failedTitle: "Não deu para responder pela notificação",
            failedBody: "Toque para abrir o card e responder por lá.",
        };
        const acceptClick = () =>
            clickEvent(CARD_URL, {
                action: "accept-recommendation",
                reply: REPLY,
            });

        it("adds the button and keeps the reply in the data only when the payload has one", async () => {
            const { listeners, showNotification } = loadWorker();
            const push = pushEvent({
                json: () => ({
                    id: "waiting_input_r1_u1",
                    title: "O agente tem perguntas",
                    body: "Login pergunta: Qual? Recomendação: GitHub OAuth.",
                    url: CARD_URL,
                    reply: REPLY,
                }),
            });

            listeners.get("push")?.(push.event);
            await push.settled();

            expect(showNotification).toHaveBeenCalledWith(
                "O agente tem perguntas",
                {
                    body: "Login pergunta: Qual? Recomendação: GitHub OAuth.",
                    tag: "waiting_input_r1_u1",
                    icon: "/apple-icon.png",
                    actions: [
                        {
                            action: "accept-recommendation",
                            title: "Aceitar recomendação",
                        },
                    ],
                    data: { url: CARD_URL, reply: REPLY },
                }
            );
        });

        it.each([
            ["no token", { action: "Aceitar" }],
            ["no label", { token: OPAQUE_TOKEN }],
        ])("shows no button for a reply with %s", async (_name, reply) => {
            const { listeners, showNotification } = loadWorker();
            const push = pushEvent({
                json: () => ({ title: "T", url: CARD_URL, reply }),
            });

            listeners.get("push")?.(push.event);
            await push.settled();

            const options = (
                showNotification.mock.calls as unknown as [
                    string,
                    Record<string, unknown>,
                ][]
            )[0][1];
            expect(options).not.toHaveProperty("actions");
            expect(options.data).toEqual({ url: CARD_URL });
        });

        it("posts the token to its own origin with no credentials and confirms the answer", async () => {
            const { listeners, showNotification, openWindow, fetch } =
                loadWorker();
            const click = acceptClick();

            listeners.get("notificationclick")?.(click.event);
            await click.settled();

            expect(fetch).toHaveBeenCalledWith(
                "/api/push-replies",
                expect.objectContaining({
                    method: "POST",
                    credentials: "omit",
                    body: JSON.stringify({ token: REPLY.token }),
                })
            );
            expect(showNotification).toHaveBeenCalledWith("Resposta enviada", {
                body: REPLY.doneBody,
                tag: "waiting_input_r1_u1",
                icon: "/apple-icon.png",
                data: { url: `${ORIGIN}${CARD_URL}` },
            });
            expect(openWindow).not.toHaveBeenCalled();
        });

        it.each([
            ["a 409", () => Promise.resolve({ ok: false, status: 409 })],
            ["a 401", () => Promise.resolve({ ok: false, status: 401 })],
            ["a network error", () => Promise.reject(new TypeError("net"))],
        ])("opens the card after %s", async (_name, answer) => {
            const { listeners, showNotification, openWindow } = loadWorker(
                [],
                answer
            );
            const click = acceptClick();

            listeners.get("notificationclick")?.(click.event);
            await click.settled();

            expect(openWindow).toHaveBeenCalledWith(`${ORIGIN}${CARD_URL}`);
            expect(showNotification).not.toHaveBeenCalled();
        });

        it("gives up after 8 seconds and opens the card", async () => {
            vi.useFakeTimers();
            try {
                const { listeners, openWindow } = loadWorker(
                    [],
                    (_url, init) =>
                        new Promise((_resolve, reject) => {
                            (
                                init as { signal: AbortSignal }
                            ).signal.addEventListener("abort", () =>
                                reject(new Error("aborted"))
                            );
                        })
                );
                const click = acceptClick();

                listeners.get("notificationclick")?.(click.event);
                await vi.advanceTimersByTimeAsync(REPLY_TIMEOUT_MS);
                await click.settled();

                expect(openWindow).toHaveBeenCalledWith(`${ORIGIN}${CARD_URL}`);
            } finally {
                vi.useRealTimers();
            }
        });

        it("shows the failure notice when the window cannot be opened", async () => {
            const { listeners, showNotification, openWindow } = loadWorker(
                [],
                () => Promise.resolve({ ok: false })
            );
            openWindow.mockRejectedValue(new Error("not allowed"));
            const click = acceptClick();

            listeners.get("notificationclick")?.(click.event);
            await click.settled();

            expect(showNotification).toHaveBeenCalledWith(
                REPLY.failedTitle,
                expect.objectContaining({
                    body: REPLY.failedBody,
                    data: { url: `${ORIGIN}${CARD_URL}` },
                })
            );
        });

        it("does not call the API when the body of the notification is clicked", async () => {
            const { listeners, openWindow, fetch } = loadWorker();
            const click = clickEvent(CARD_URL, { reply: REPLY });

            listeners.get("notificationclick")?.(click.event);
            await click.settled();

            expect(fetch).not.toHaveBeenCalled();
            expect(openWindow).toHaveBeenCalledWith(`${ORIGIN}${CARD_URL}`);
        });
    });
});
