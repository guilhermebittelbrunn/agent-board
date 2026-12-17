import { randomBytes } from "node:crypto";
import { hashRunSecret } from "@/(shared)/lib/agent-contract/run-token";
import { PUSH_REPLY_TOKEN_PREFIX } from "./push-reply-token-format";

const SECRET_BYTES = 32;

export function mintPushReplySecret(): { secret: string; secretHash: string } {
    const secret = randomBytes(SECRET_BYTES).toString("base64url");
    return { secret, secretHash: hashRunSecret(secret) };
}

export const pushReplyTokenOf = (id: string, secret: string): string =>
    `${PUSH_REPLY_TOKEN_PREFIX}${id}_${secret}`;
