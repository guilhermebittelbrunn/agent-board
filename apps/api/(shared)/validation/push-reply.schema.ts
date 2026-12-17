import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { z } from "zod";

const TOKEN_MAX_LENGTH = 256;

const acceptPushReplySchema = z.object({
    token: z.string().min(1).max(TOKEN_MAX_LENGTH),
});

export type AcceptPushReplyInput = z.infer<typeof acceptPushReplySchema>;

type Parsed<T> = { ok: true; value: T } | { ok: false; response: Response };

export function parseAcceptPushReply(
    body: unknown
): Parsed<AcceptPushReplyInput> {
    const parsed = acceptPushReplySchema.safeParse(body);
    return parsed.success
        ? { ok: true, value: parsed.data }
        : {
              ok: false,
              response: Response.json(
                  { error: { code: "VALIDATION_FAILED" } },
                  { status: HTTP_STATUS.BAD_REQUEST }
              ),
          };
}
