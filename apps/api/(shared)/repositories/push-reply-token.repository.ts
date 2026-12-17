import { PUSH_REPLY_TTL_MS } from "@repo/kanban-contract";
import { matchesRunToken } from "@/(shared)/lib/agent-contract/run-token";
import { isUsableDocumentId } from "@/(shared)/lib/pagination";
import {
    mintPushReplySecret,
    pushReplyTokenOf,
} from "@/(shared)/lib/push-reply/push-reply-token";
import type { ParsedPushReplyToken } from "@/(shared)/lib/push-reply/push-reply-token-format";
import db from "../infra/database";
import {
    PUSH_REPLY_TOKEN_TABLE,
    type PushReplyTokenRecord,
    pushReplyTokenMapper,
} from "../mappers/push-reply-token.mapper";
import { BaseRepository } from "./base.repository";

export type PushReplyTokenRefusal =
    | "PUSH_REPLY_TOKEN_INVALID"
    | "PUSH_REPLY_TOKEN_EXPIRED"
    | "PUSH_REPLY_TOKEN_USED";

export type ConsumePushReplyResult =
    | { ok: true; record: PushReplyTokenRecord }
    | { ok: false; code: PushReplyTokenRefusal };

export type PushReplyTokenInput = Pick<
    PushReplyTokenRecord,
    "userId" | "boardId" | "cardId" | "questionEventId" | "option"
>;

/** Documents are never deleted by the API: the TTL policy on `expiresAt` removes them. */
class PushReplyTokenRepository extends BaseRepository<PushReplyTokenRecord> {
    constructor() {
        super(db, PUSH_REPLY_TOKEN_TABLE, pushReplyTokenMapper);
    }

    /** Answers the token in clear: this is the only moment it exists outside the push. */
    async issue(input: PushReplyTokenInput, now: Date): Promise<string> {
        const ref = this.db.collection(this.table).doc();
        const { secret, secretHash } = mintPushReplySecret();
        await ref.set(
            pushReplyTokenMapper.toPersistence({
                ...input,
                secretHash,
                expiresAt: new Date(
                    now.getTime() + PUSH_REPLY_TTL_MS
                ).toISOString(),
                usedAt: null,
                createdAt: now.toISOString(),
                updatedAt: now.toISOString(),
            })
        );
        return pushReplyTokenOf(ref.id, secret);
    }

    /** Checks and spends the token in one transaction, so two clicks cannot both win. */
    async consume(
        parsed: ParsedPushReplyToken,
        now: Date
    ): Promise<ConsumePushReplyResult> {
        if (!isUsableDocumentId(parsed.id)) {
            return { ok: false, code: "PUSH_REPLY_TOKEN_INVALID" };
        }
        const ref = this.db.collection(this.table).doc(parsed.id);
        return await this.db.runTransaction(
            async (transaction): Promise<ConsumePushReplyResult> => {
                const snapshot = await transaction.get(ref);
                const record = snapshot.exists
                    ? this.toDTO(snapshot.id, snapshot.data() ?? {})
                    : null;
                if (
                    record === null ||
                    !matchesRunToken(parsed.secret, record.secretHash)
                ) {
                    return { ok: false, code: "PUSH_REPLY_TOKEN_INVALID" };
                }
                if (now.getTime() >= Date.parse(record.expiresAt)) {
                    return { ok: false, code: "PUSH_REPLY_TOKEN_EXPIRED" };
                }
                if (record.usedAt !== null) {
                    return { ok: false, code: "PUSH_REPLY_TOKEN_USED" };
                }
                transaction.update(ref, { usedAt: now, updatedAt: now });
                return { ok: true, record };
            }
        );
    }
}

export const pushReplyTokenRepository = new PushReplyTokenRepository();
