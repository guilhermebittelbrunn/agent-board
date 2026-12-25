import type { ChatWebhookTestDTO } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { chatTestMessage } from "@/(shared)/lib/chat-webhook/chat-message";
import { deliverToChat } from "@/(shared)/lib/chat-webhook/chat-notices";
import { credentialsKey } from "@/(shared)/lib/credentials/credentials-key";
import { chatWebhookRepository } from "@/(shared)/repositories/chat-webhook.repository";
import { requireBoardApi } from "@/app/(guards)/board";
import { env } from "@/env";

const errorResponse = (code: string, status: number) =>
    Response.json({ error: { code } }, { status });

/** Sends a fixed message on the saved webhook and answers whether the channel took it. */
export const POST = requireBoardApi("configure", async (_req, ctx) => {
    const found = await chatWebhookRepository.findWithSealed(ctx.board.id);
    if (found === null) {
        return errorResponse("CHAT_WEBHOOK_NOT_FOUND", HTTP_STATUS.NOT_FOUND);
    }
    const key = credentialsKey(env);
    if (key === null) {
        return errorResponse(
            "CHAT_WEBHOOK_ENCRYPTION_NOT_CONFIGURED",
            HTTP_STATUS.SERVICE_UNAVAILABLE
        );
    }
    const result = await deliverToChat(
        ctx.board.id,
        found.sealed,
        key,
        chatTestMessage(ctx.board, env.NEXT_PUBLIC_APP_URL)
    );
    const failure = result.ok
        ? null
        : { reason: result.reason, status: result.status };
    const now = new Date();
    await chatWebhookRepository.recordDelivery({
        boardId: ctx.board.id,
        sealed: found.sealed,
        failure,
        now,
    });
    const data: ChatWebhookTestDTO = {
        accepted: result.ok,
        lastError: failure && { at: now.toISOString(), ...failure },
    };
    return Response.json({ data });
});
