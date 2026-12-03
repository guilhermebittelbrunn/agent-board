import { createHash } from "node:crypto";
import type { PushDeviceType, PushSubscriptionDTO } from "@repo/sdk/src/types";
import type { AllOptional } from "@repo/shared/utils";
import { normalizeFirestoreInstant, stringIfExists } from "@repo/shared/utils";
import Mapper from "./Mapper";

export const PUSH_SUBSCRIPTION_TABLE = "pushSubscription";

export type PushSubscriptionFirestoreRow = Record<string, unknown> & {
    id: string;
};

/** Internal to the API: carries the endpoint and keys, so it never goes into a response or a log. */
export type PushSubscriptionRecord = PushSubscriptionDTO & {
    userId: string;
    endpoint: string;
    p256dh: string;
    auth: string;
    vapidPublicKey: string;
    updatedAt: string;
};

const DEVICE_TYPES = new Set<PushDeviceType>(["desktop", "mobile", "tablet"]);

const deviceTypeOrNull = (value: unknown): PushDeviceType | null =>
    typeof value === "string" && DEVICE_TYPES.has(value as PushDeviceType)
        ? (value as PushDeviceType)
        : null;

const PERSISTED_KEYS: (keyof PushSubscriptionRecord)[] = [
    "userId",
    "endpoint",
    "p256dh",
    "auth",
    "vapidPublicKey",
    "browser",
    "os",
    "deviceType",
    "createdAt",
    "updatedAt",
];

class PushSubscriptionMapper extends Mapper<
    PushSubscriptionFirestoreRow,
    PushSubscriptionRecord
> {
    toDTO(row: PushSubscriptionFirestoreRow): PushSubscriptionRecord {
        const { id, ...record } = row;
        return {
            id,
            userId: String(record.userId ?? ""),
            endpoint: String(record.endpoint ?? ""),
            p256dh: String(record.p256dh ?? ""),
            auth: String(record.auth ?? ""),
            vapidPublicKey: String(record.vapidPublicKey ?? ""),
            browser: stringIfExists(record.browser),
            os: stringIfExists(record.os),
            deviceType: deviceTypeOrNull(record.deviceType),
            createdAt: normalizeFirestoreInstant(record.createdAt),
            updatedAt: normalizeFirestoreInstant(record.updatedAt),
        };
    }

    toPersistence(
        input: AllOptional<PushSubscriptionRecord>
    ): AllOptional<Record<string, unknown>> {
        const out: Record<string, unknown> = {};
        for (const key of PERSISTED_KEYS) {
            if (input[key] !== undefined) {
                out[key] = input[key];
            }
        }
        return out as AllOptional<Record<string, unknown>>;
    }
}

export const pushSubscriptionMapper = new PushSubscriptionMapper();

/** The same endpoint always lands on the same document, in the API and in the browser. */
export const pushSubscriptionIdOf = (endpoint: string): string =>
    createHash("sha256").update(endpoint).digest("base64url");

export function toPushSubscriptionDTO(
    record: PushSubscriptionRecord
): PushSubscriptionDTO {
    return {
        id: record.id,
        browser: record.browser,
        os: record.os,
        deviceType: record.deviceType,
        createdAt: record.createdAt,
    };
}
