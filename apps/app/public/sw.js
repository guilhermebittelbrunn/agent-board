const FALLBACK_TITLE = self.location.hostname;

self.addEventListener("push", (event) => {
    let message = null;
    try {
        message = event.data ? event.data.json() : null;
    } catch {
        message = null;
    }
    event.waitUntil(
        self.registration.showNotification(message?.title || FALLBACK_TITLE, {
            body: message?.body || "",
            tag: message?.id,
            icon: "/apple-icon.png",
            data: { url: message?.url || "/" },
        })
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
    if (open) {
        await open.navigate(href);
        await open.focus();
        return;
    }
    await self.clients.openWindow(href);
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
    event.waitUntil(openOrFocus(target.href));
});
