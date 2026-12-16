const FALLBACK_TITLE = self.location.hostname;
const ACCEPT_RECOMMENDATION = "accept-recommendation";
const REPLY_PATH = "/api/push-replies";
const REPLY_TIMEOUT_MS = 8000;

function notificationOptions(message) {
    const options = {
        body: message?.body || "",
        tag: message?.id,
        icon: "/apple-icon.png",
        data: { url: message?.url || "/" },
    };
    const reply = message?.reply;
    if (typeof reply?.token === "string" && typeof reply?.action === "string") {
        options.actions = [
            { action: ACCEPT_RECOMMENDATION, title: reply.action },
        ];
        options.data.reply = reply;
    }
    return options;
}

self.addEventListener("push", (event) => {
    let message = null;
    try {
        message = event.data ? event.data.json() : null;
    } catch {
        message = null;
    }
    event.waitUntil(
        self.registration.showNotification(
            message?.title || FALLBACK_TITLE,
            notificationOptions(message)
        )
    );
});

async function openOrFocus(href) {
    const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
    });
    const open = windows.find(
        (client) => new URL(client.url).origin === self.location.origin
    );
    // navigate() rejects for a window this worker does not control yet, such as the tab that
    // subscribed before any reload; that one gets a new window instead.
    const navigated = open
        ? await open.navigate(href).then(
              (client) => client ?? open,
              () => null
          )
        : null;
    if (navigated) {
        await navigated.focus();
        return;
    }
    await self.clients.openWindow(href);
}

async function postReply(token) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REPLY_TIMEOUT_MS);
    try {
        const response = await fetch(REPLY_PATH, {
            method: "POST",
            credentials: "omit",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token }),
            signal: controller.signal,
        });
        return response.ok;
    } catch {
        return false;
    } finally {
        clearTimeout(timer);
    }
}

// Firefox only lets a window open shortly after the click, so a slow reply can lose that
// right; the failure notice then carries the card URL for a second, fresh tap.
async function acceptRecommendation(reply, href, tag) {
    const accepted = await postReply(reply.token);
    const icon = "/apple-icon.png";
    if (accepted) {
        await self.registration.showNotification(reply.doneTitle, {
            body: reply.doneBody,
            tag,
            icon,
            data: { url: href },
        });
        return;
    }
    try {
        await openOrFocus(href);
    } catch {
        await self.registration.showNotification(reply.failedTitle, {
            body: reply.failedBody,
            tag,
            icon,
            data: { url: href },
        });
    }
}

self.addEventListener("notificationclick", (event) => {
    event.notification.close();
    let target;
    try {
        target = new URL(
            event.notification.data?.url || "/",
            self.location.origin
        );
    } catch {
        return;
    }
    if (target.origin !== self.location.origin) {
        return;
    }
    const reply = event.notification.data?.reply;
    if (event.action === ACCEPT_RECOMMENDATION && reply?.token) {
        event.waitUntil(
            acceptRecommendation(reply, target.href, event.notification.tag)
        );
        return;
    }
    event.waitUntil(openOrFocus(target.href));
});
