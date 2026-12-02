import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { logEvent } from "@repo/shared/utils/helpers/log";
import { isFirestoreQuotaError } from "@/(shared)/infra/firestore-errors";
import { withFirestoreQuota } from "@/(shared)/lib/firestore-quota";
import { githubWebhookSecret } from "@/(shared)/lib/github/github-app-config";
import { githubAppNotConfiguredResponse } from "@/(shared)/lib/github/github-errors";
import { applyWebhookEvent } from "@/(shared)/lib/github/github-webhook-events";
import { isValidWebhookSignature } from "@/(shared)/lib/github/github-webhook-signature";
import {
    handlePullRequestWebhook,
    isPullRequestWebhook,
} from "@/(shared)/lib/pull-request/pull-request-webhook";
import { readCappedBody } from "@/(shared)/lib/read-capped-body";
import { webhookDeliveryRepository } from "@/(shared)/repositories/webhook-delivery.repository";
import { env } from "@/env";

/**
 * Far above the events handled here, far below GitHub's 25 MB ceiling: the body is read
 * before its signature can be checked, so this is what an anonymous caller can make the
 * API buffer.
 */
const WEBHOOK_MAX_BYTES = 1_048_576;

const errorResponse = (code: string, status: number): Response =>
    Response.json({ error: { code } }, { status });

function parseJson(body: Buffer): unknown {
    try {
        return JSON.parse(body.toString("utf8"));
    } catch {
        return;
    }
}

/**
 * A failed check answers 503 like a failed card write, so the delivery stays redeliverable
 * instead of risking a second agent run; quota errors keep their own 503.
 */
async function wasProcessed(
    delivery: string,
    event: string
): Promise<boolean | "check-failed"> {
    try {
        return await webhookDeliveryRepository.isProcessed(delivery);
    } catch (error) {
        if (isFirestoreQuotaError(error)) {
            throw error;
        }
        logEvent("github", "webhook-delivery-check-failed", {
            event,
            delivery,
        });
        return "check-failed";
    }
}

async function recordDelivery(delivery: string, event: string): Promise<void> {
    try {
        await webhookDeliveryRepository.markProcessed({
            id: delivery,
            event,
            now: new Date(),
        });
    } catch {
        logEvent("github", "webhook-delivery-record-failed", {
            event,
            delivery,
        });
    }
}

/** Answers a `Response` when the delivery stops here, or whether it changed a card. */
async function handlePullRequestDelivery(
    event: string,
    payload: unknown,
    delivery: string | null
): Promise<Response | boolean> {
    const processed = delivery ? await wasProcessed(delivery, event) : false;
    if (processed === "check-failed") {
        return errorResponse(
            "GITHUB_WEBHOOK_PROCESSING_FAILED",
            HTTP_STATUS.SERVICE_UNAVAILABLE
        );
    }
    if (processed) {
        logEvent("github", "webhook-delivery-repeated", { event, delivery });
        return Response.json({ data: { handled: false, repeated: true } });
    }

    const result = await handlePullRequestWebhook(event, payload, {
        delivery,
    });
    if (!result.ok) {
        logEvent("github", "webhook-pull-request-refused", {
            event,
            delivery,
            code: result.code,
        });
        return errorResponse(result.code, result.status);
    }
    if (result.handled && delivery) {
        await recordDelivery(delivery, event);
    }
    return result.handled;
}

export const POST = withFirestoreQuota(async (req: Request) => {
    const secret = githubWebhookSecret(env);
    if (!secret) {
        return githubAppNotConfiguredResponse();
    }

    const body = req.body
        ? await readCappedBody(req.body, WEBHOOK_MAX_BYTES)
        : Buffer.alloc(0);
    if (body === null) {
        return errorResponse(
            "GITHUB_WEBHOOK_PAYLOAD_TOO_LARGE",
            HTTP_STATUS.PAYLOAD_TOO_LARGE
        );
    }

    if (
        !isValidWebhookSignature(
            body,
            req.headers.get("x-hub-signature-256"),
            secret
        )
    ) {
        logEvent("github", "webhook-signature-invalid");
        return errorResponse(
            "GITHUB_WEBHOOK_SIGNATURE_INVALID",
            HTTP_STATUS.UNAUTHORIZED
        );
    }

    const event = req.headers.get("x-github-event") ?? "unknown";
    const delivery = req.headers.get("x-github-delivery");
    const payload = parseJson(body);
    const outcome =
        payload === undefined ? null : applyWebhookEvent(event, payload);

    if (!outcome || outcome.invalid) {
        logEvent("github", "webhook-payload-invalid", { event, delivery });
        return errorResponse(
            "GITHUB_WEBHOOK_PAYLOAD_INVALID",
            HTTP_STATUS.BAD_REQUEST
        );
    }

    let handled = outcome.handled;
    if (!handled && isPullRequestWebhook(event)) {
        const result = await handlePullRequestDelivery(
            event,
            payload,
            delivery
        );
        if (result instanceof Response) {
            return result;
        }
        handled = result;
    }

    logEvent("github", "webhook-received", {
        event,
        delivery,
        action: outcome.action,
        handled,
    });
    return Response.json({ data: { handled } });
});
