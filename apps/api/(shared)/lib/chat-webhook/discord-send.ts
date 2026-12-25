const SEND_TIMEOUT_MS = 5000;

export type DiscordSendResult =
    | { ok: true }
    | {
          ok: false;
          reason: "http" | "timeout" | "network";
          status: number | null;
      };

/** Never throws: a `fetch` error can carry the URL, which is a secret, in its message. */
export async function sendDiscordMessage(
    url: string,
    content: string
): Promise<DiscordSendResult> {
    try {
        const response = await fetch(`${url}?wait=true`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
            redirect: "manual",
            cache: "no-store",
            signal: AbortSignal.timeout(SEND_TIMEOUT_MS),
        });
        await response.body?.cancel();
        return response.ok
            ? { ok: true }
            : { ok: false, reason: "http", status: response.status };
    } catch (error) {
        const timedOut =
            error instanceof Error && error.name === "TimeoutError";
        return {
            ok: false,
            reason: timedOut ? "timeout" : "network",
            status: null,
        };
    }
}
