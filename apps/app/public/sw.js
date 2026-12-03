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
