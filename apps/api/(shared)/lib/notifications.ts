import type {
    NotificationParamValue,
    NotificationType,
} from "@repo/sdk/src/types";
import { logEvent } from "@repo/shared/utils/helpers/log";
import { notificationRepository } from "../repositories/notification.repository";

export const NOTIFICATION_RETENTION_DAYS = 90;
const MS_PER_DAY = 86_400_000;

export type EmitNotificationInput = {
    userId: string;
    type: NotificationType;
    params: Record<string, NotificationParamValue>;
    /** Same key, same person, same notification: a producer that runs twice cannot notify twice. */
    dedupeKey?: string;
};

/** The id the stored notification gets; `null` when it has no dedupe key and Firestore picks one. */
export function notificationDocumentId(
    input: EmitNotificationInput
): string | null {
    return input.dedupeKey
        ? `${input.type}_${input.dedupeKey}_${input.userId}`
        : null;
}

/** Server-only: the owner always comes from a profile the server resolved, never from a client. */
export function emitNotification(
    input: EmitNotificationInput,
    now: Date = new Date()
): Promise<"created" | "duplicate"> {
    return notificationRepository.emitOnce(
        {
            userId: input.userId,
            type: input.type,
            params: input.params,
            createdAt: now,
            expiresAt: new Date(
                now.getTime() + NOTIFICATION_RETENTION_DAYS * MS_PER_DAY
            ),
        },
        notificationDocumentId(input)
    );
}

/** For producers whose own work must not fail because a notice could not be stored. */
export async function emitNotificationQuietly(
    input: EmitNotificationInput,
    now?: Date
): Promise<"created" | "duplicate" | "failed"> {
    try {
        return await emitNotification(input, now);
    } catch (error) {
        // Only the error name: a Firestore message echoes document paths and payloads.
        logEvent("notifications", "emit-failed", {
            type: input.type,
            reason: error instanceof Error ? error.name : "unknown",
        });
        return "failed";
    }
}
