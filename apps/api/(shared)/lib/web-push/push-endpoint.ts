const PUSH_HOST_SUFFIXES = [
    ".push.services.mozilla.com",
    ".push.apple.com",
    ".notify.windows.com",
] as const;
const PUSH_HOSTS = ["fcm.googleapis.com"] as const;

/**
 * The API calls this URL with a POST, so it must point at a real push service: anything
 * else would let a signed-in person make the server request an arbitrary host.
 */
export function isAllowedPushEndpoint(endpoint: string): boolean {
    let url: URL;
    try {
        url = new URL(endpoint);
    } catch {
        return false;
    }
    if (url.protocol !== "https:" || url.port !== "") {
        return false;
    }
    const host = url.hostname.toLowerCase();
    return (
        (PUSH_HOSTS as readonly string[]).includes(host) ||
        PUSH_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))
    );
}
