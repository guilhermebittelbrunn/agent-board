import { FIRESTORE_QUOTA_EXCEEDED } from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { logEvent } from "@repo/shared/utils/helpers/log";
import { isFirestoreQuotaError } from "../infra/firestore-errors";

export const firestoreQuotaResponse = (): Response =>
    Response.json(
        { error: { code: FIRESTORE_QUOTA_EXCEEDED } },
        { status: HTTP_STATUS.SERVICE_UNAVAILABLE }
    );

/**
 * Next route handlers have no error middleware, so every guard (and each route without
 * one) wraps its handler here. The Firestore message names document paths, so neither the
 * body nor the log carries it.
 */
export function withFirestoreQuota<TArgs extends unknown[]>(
    handler: (...args: TArgs) => Promise<Response>
): (...args: TArgs) => Promise<Response> {
    return async (...args: TArgs): Promise<Response> => {
        try {
            return await handler(...args);
        } catch (error) {
            if (!isFirestoreQuotaError(error)) {
                throw error;
            }
            logEvent("request", "firestore_quota_exhausted", {});
            return firestoreQuotaResponse();
        }
    };
}
