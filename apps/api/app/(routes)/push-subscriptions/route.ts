import type { PushSubscriptionsDTO } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { logEvent } from "@repo/shared/utils/helpers/log";
import { parseRequestJson } from "@/(shared)/lib/parse-request-json";
import { describeUserAgent } from "@/(shared)/lib/user-agent";
import { webPushKeys } from "@/(shared)/lib/web-push/web-push-config";
import {
    pushSubscriptionIdOf,
    toPushSubscriptionDTO,
} from "@/(shared)/mappers/push-subscription.mapper";
import { pushSubscriptionRepository } from "@/(shared)/repositories/push-subscription.repository";
import { parseCreatePushSubscription } from "@/(shared)/validation/push-subscription.schema";
import { requireSessionApi } from "@/app/(guards)/session";
import { env } from "@/env";

const PUSH_DEVICES_MAX = 10;

/** The person's own devices, never anyone else's, and never an endpoint or a key. */
export const GET = requireSessionApi(async (_req, ctx) => {
    const keys = webPushKeys(env);
    const subscriptions =
        keys === null
            ? []
            : await pushSubscriptionRepository.listByUser(ctx.profile.id);
    const data: PushSubscriptionsDTO = {
        publicKey: keys?.publicKey ?? null,
        devices: subscriptions
            .sort((left, right) =>
                right.createdAt.localeCompare(left.createdAt)
            )
            .map(toPushSubscriptionDTO),
    };
    return Response.json({ data });
});

export const POST = requireSessionApi(async (req, ctx) => {
    const keys = webPushKeys(env);
    if (keys === null) {
        return Response.json(
            { error: { code: "WEB_PUSH_NOT_CONFIGURED" } },
            { status: HTTP_STATUS.SERVICE_UNAVAILABLE }
        );
    }
    const body = await parseRequestJson(req);
    if (!body.ok) {
        return body.response;
    }
    const parsed = parseCreatePushSubscription(body.value);
    if (!parsed.ok) {
        return parsed.response;
    }

    const id = pushSubscriptionIdOf(parsed.value.endpoint);
    const owned = await pushSubscriptionRepository.listByUser(ctx.profile.id);
    if (owned.filter((device) => device.id !== id).length >= PUSH_DEVICES_MAX) {
        return Response.json(
            { error: { code: "PUSH_SUBSCRIPTION_LIMIT_REACHED" } },
            { status: HTTP_STATUS.CONFLICT }
        );
    }

    const label = describeUserAgent(req.headers.get("user-agent"));
    const stored = await pushSubscriptionRepository.upsert(
        id,
        {
            userId: ctx.profile.id,
            endpoint: parsed.value.endpoint,
            p256dh: parsed.value.keys.p256dh,
            auth: parsed.value.keys.auth,
            vapidPublicKey: keys.publicKey,
            browser: label?.browser ?? null,
            os: label?.os ?? null,
            deviceType: label?.deviceType ?? null,
        },
        new Date()
    );
    logEvent("push", "subscribed", { subscriptionId: id });
    return Response.json(
        { data: toPushSubscriptionDTO(stored) },
        { status: HTTP_STATUS.CREATED }
    );
});
