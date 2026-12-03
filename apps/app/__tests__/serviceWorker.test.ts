// @vitest-environment node
import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, it, vi } from "vitest";

const SCRIPT = readFileSync(path.resolve(__dirname, "../public/sw.js"), "utf8");
const ORIGIN = "https://painel.example.dev";

type Listener = (event: Record<string, unknown>) => void;

function loadWorker(
    windows: {
        url: string;
        navigate: () => unknown;
        focus: () => unknown;
    }[] = []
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
    vm.runInNewContext(SCRIPT, { self, URL });
    return { listeners, showNotification, openWindow };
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

const clickEvent = (url: string | undefined) => {
    const waits: Promise<unknown>[] = [];
    const close = vi.fn();
    return {
        event: {
            notification: {
                close,
                data: url === undefined ? undefined : { url },
            },
            waitUntil: (work: Promise<unknown>) => waits.push(work),
        },
        close,
        settled: () => Promise.all(waits),
    };
};

describe("sw.js", () => {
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
});
