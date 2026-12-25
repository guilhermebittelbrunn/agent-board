import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { recordBoardActivity } from "@/(shared)/lib/activity-log";
import { credentialsKey } from "@/(shared)/lib/credentials/credentials-key";
import { parseRequestJson } from "@/(shared)/lib/parse-request-json";
import { toBoardChatWebhookDTO } from "@/(shared)/mappers/chat-webhook.mapper";
import { chatWebhookRepository } from "@/(shared)/repositories/chat-webhook.repository";
import { parseSaveChatWebhook } from "@/(shared)/validation/chat-webhook.schema";
import { requireBoardApi } from "@/app/(guards)/board";
import { env } from "@/env";

const errorResponse = (code: string, status: number) =>
    Response.json({ error: { code } }, { status });

export const GET = requireBoardApi("configure", async (_req, ctx) => {
    const webhook = await chatWebhookRepository.findById(ctx.board.id);
    return Response.json({
        data: toBoardChatWebhookDTO(webhook, credentialsKey(env) !== null),
    });
});

export const PUT = requireBoardApi("configure", async (req, ctx) => {
    const body = await parseRequestJson(req);
    if (!body.ok) {
        return body.response;
    }
    const parsed = parseSaveChatWebhook(body.value);
    if (!parsed.ok) {
        return parsed.response;
    }
    const { url, events } = parsed.value;
    const key = credentialsKey(env);
    if (url !== undefined && key === null) {
        return errorResponse(
            "CHAT_WEBHOOK_ENCRYPTION_NOT_CONFIGURED",
            HTTP_STATUS.SERVICE_UNAVAILABLE
        );
    }
    const saved = await chatWebhookRepository.save({
        boardId: ctx.board.id,
        events,
        url: url !== undefined && key !== null ? { value: url, key } : null,
        now: new Date(),
    });
    if (saved === null) {
        return errorResponse(
            "CHAT_WEBHOOK_URL_REQUIRED",
            HTTP_STATUS.UNPROCESSABLE_ENTITY
        );
    }
    if (saved.change !== null) {
        await recordBoardActivity(
            { ...ctx, boardId: ctx.board.id },
            { kind: "chat_webhook_save", change: saved.change }
        );
    }
    return Response.json({
        data: toBoardChatWebhookDTO(saved.webhook, key !== null),
    });
});

export const DELETE = requireBoardApi("configure", async (_req, ctx) => {
    const removed = await chatWebhookRepository.remove(
        ctx.board.id,
        new Date()
    );
    if (!removed) {
        return errorResponse("CHAT_WEBHOOK_NOT_FOUND", HTTP_STATUS.NOT_FOUND);
    }
    await recordBoardActivity(
        { ...ctx, boardId: ctx.board.id },
        { kind: "chat_webhook_remove" }
    );
    return new Response(null, { status: 204 });
});
