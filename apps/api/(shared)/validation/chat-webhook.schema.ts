import { discordWebhookUrlSchema } from "@repo/kanban-contract";
import {
    CHAT_WEBHOOK_EVENTS,
    type SaveBoardChatWebhookRequest,
} from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { z } from "zod";

type Parsed<T> = { ok: true; value: T } | { ok: false; response: Response };

const saveSchema = z.object({
    url: discordWebhookUrlSchema.optional(),
    events: z
        .array(z.enum(CHAT_WEBHOOK_EVENTS))
        .min(1)
        .transform((events) => [...new Set(events)]),
});

const refused = (code: string, status: number) => ({
    ok: false as const,
    response: Response.json({ error: { code } }, { status }),
});

/** A URL that is not a Discord webhook gets its own code, so the form can point at the field. */
export function parseSaveChatWebhook(
    body: unknown
): Parsed<SaveBoardChatWebhookRequest> {
    const parsed = saveSchema.safeParse(body);
    if (parsed.success) {
        return { ok: true, value: parsed.data };
    }
    const urlRefused = parsed.error.issues.some(
        (issue) => issue.path[0] === "url" && issue.code !== "invalid_type"
    );
    return urlRefused
        ? refused("CHAT_WEBHOOK_URL_INVALID", HTTP_STATUS.UNPROCESSABLE_ENTITY)
        : refused("VALIDATION_FAILED", HTTP_STATUS.BAD_REQUEST);
}
