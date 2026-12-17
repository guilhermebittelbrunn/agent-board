export const PUSH_REPLY_TOKEN_PREFIX = "kbp_";

/**
 * `kbp_<id>_<secret>`: Firestore's generated ids have no `_`, so the first one after the
 * prefix splits the parts, and the secret is 32 random bytes in base64url (43 characters).
 */
const PUSH_REPLY_TOKEN = /^kbp_([A-Za-z0-9]{1,128})_([A-Za-z0-9_-]{43})$/;

export type ParsedPushReplyToken = { id: string; secret: string };

export function parsePushReplyToken(
    token: string
): ParsedPushReplyToken | null {
    const match = PUSH_REPLY_TOKEN.exec(token);
    return match ? { id: match[1], secret: match[2] } : null;
}
