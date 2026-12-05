import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { logEvent } from "@repo/shared/utils/helpers/log";
import {
    type RouteIdParamsContext,
    resolveIdFromContext,
} from "@/(shared)/lib/resolve-route-id";
import { pushSubscriptionRepository } from "@/(shared)/repositories/push-subscription.repository";
import { requireSessionApi } from "@/app/(guards)/session";

export const DELETE = requireSessionApi<RouteIdParamsContext>(
    async (_req, ctx) => {
        const id = await resolveIdFromContext(ctx);
        const deleted = await pushSubscriptionRepository.deleteOwned(
            id,
            ctx.profile.id
        );
        if (!deleted) {
            return Response.json(
                { error: { code: "PUSH_SUBSCRIPTION_NOT_FOUND" } },
                { status: HTTP_STATUS.NOT_FOUND }
            );
        }
        logEvent("push", "unsubscribed", { subscriptionId: id });
        return new Response(null, { status: 204 });
    }
);
