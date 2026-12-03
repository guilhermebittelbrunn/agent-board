import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { z } from "zod";
import { isAllowedPushEndpoint } from "@/(shared)/lib/web-push/push-endpoint";

const ENDPOINT_MAX_LENGTH = 2048;
const P256DH_BYTES = 65;
const UNCOMPRESSED_POINT_PREFIX = 0x04;
const AUTH_BYTES = 16;
const BASE64URL = /^[A-Za-z0-9_-]+$/;

const base64urlOfLength = (bytes: number) =>
    z
        .string()
        .regex(BASE64URL)
        .refine((value) => Buffer.from(value, "base64url").length === bytes);

const createPushSubscriptionSchema = z.object({
    endpoint: z.string().max(ENDPOINT_MAX_LENGTH),
    keys: z.object({
        p256dh: base64urlOfLength(P256DH_BYTES).refine(
            (value) =>
                Buffer.from(value, "base64url")[0] === UNCOMPRESSED_POINT_PREFIX
        ),
        auth: base64urlOfLength(AUTH_BYTES),
    }),
});

export type CreatePushSubscriptionInput = z.infer<
    typeof createPushSubscriptionSchema
>;

type Parsed<T> = { ok: true; value: T } | { ok: false; response: Response };

const refusal = (code: string): { ok: false; response: Response } => ({
    ok: false,
    response: Response.json(
        { error: { code } },
        { status: HTTP_STATUS.BAD_REQUEST }
    ),
});

export function parseCreatePushSubscription(
    body: unknown
): Parsed<CreatePushSubscriptionInput> {
    const parsed = createPushSubscriptionSchema.safeParse(body);
    if (!parsed.success) {
        const endpointIssue = parsed.error.issues.some(
            (issue) => issue.path[0] === "endpoint" && issue.code === "too_big"
        );
        return refusal(
            endpointIssue ? "PUSH_ENDPOINT_NOT_ALLOWED" : "VALIDATION_FAILED"
        );
    }
    if (!isAllowedPushEndpoint(parsed.data.endpoint)) {
        return refusal("PUSH_ENDPOINT_NOT_ALLOWED");
    }
    return { ok: true, value: parsed.data };
}
