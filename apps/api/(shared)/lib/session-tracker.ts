import { logEvent } from "@repo/shared/utils/helpers/log";
import type { SessionRecord } from "../mappers/session.mapper";
import { sessionRepository } from "../repositories/session.repository";
import { ACTIVITY_WINDOW_MINUTES } from "./activity-windows";
import { guardCache, sessionCacheKey } from "./guard-cache";
import { type DeviceDescription, describeUserAgent } from "./user-agent";

const MS_PER_SECOND = 1000;
const MS_PER_MINUTE = 60_000;
const LAST_SEEN_WINDOW_MS = ACTIVITY_WINDOW_MINUTES * MS_PER_MINUTE;

export type SessionTrackInput = {
    uid: string;
    sessionKey: string;
    userAgent: string | null;
    now?: Date;
};

function reasonOf(error: unknown): string {
    // Only the error name: the message of a Firestore failure carries document paths,
    // which name the account.
    return error instanceof Error ? error.name : "unknown";
}

function isStale(lastSeenAt: string, now: Date): boolean {
    return now.getTime() - Date.parse(lastSeenAt) >= LAST_SEEN_WINDOW_MS;
}

function startedAtMs(sessionKey: string): number {
    return Number(sessionKey) * MS_PER_SECOND;
}

/**
 * The key only knows the second of the sign-in. A session from the same second as the
 * watermark may have started before it, so it counts as covered: a sign-in less than a
 * second after the click has to be repeated, but none from before the click survives.
 */
function mayHaveStartedBefore(sessionKey: string, instant: string): boolean {
    return Date.parse(instant) > startedAtMs(sessionKey);
}

async function isCoveredByOthersRevocation(
    uid: string,
    sessionKey: string
): Promise<boolean> {
    const sessions = await sessionRepository.listByUid(uid);
    return sessions.some(
        (session) =>
            session.sessionKey !== sessionKey &&
            session.othersRevokedBefore !== null &&
            mayHaveStartedBefore(sessionKey, session.othersRevokedBefore)
    );
}

/**
 * The device is only filled in once: requests from the front-end servers carry none.
 * Answers the record as stored after the touch.
 */
async function touchKnownSession(
    record: SessionRecord,
    device: DeviceDescription | null,
    now: Date
): Promise<SessionRecord> {
    const missingDevice = device !== null && record.browser === null;
    if (!(missingDevice || isStale(record.lastSeenAt, now))) {
        return record;
    }
    await sessionRepository.touchSeen(
        record.id,
        now,
        missingDevice ? device : null
    );
    return {
        ...record,
        lastSeenAt: now.toISOString(),
        ...(missingDevice ? device : {}),
    };
}

/** Rewriting an entry would push its expiry forward, so only a fresh read or a touch is cached. */
async function cacheTouchedSession(seen: {
    cacheKey: string;
    record: SessionRecord;
    fromCache: boolean;
    device: DeviceDescription | null;
    now: Date;
}): Promise<void> {
    const { cacheKey, record, fromCache, device, now } = seen;
    try {
        const touched = await touchKnownSession(record, device, now);
        if (!fromCache || touched !== record) {
            guardCache.session.set(cacheKey, touched);
        }
    } catch (error) {
        guardCache.session.delete(cacheKey);
        logEvent("auth", "session-touch-failed", { reason: reasonOf(error) });
    }
}

/** Covered by an earlier "end the other sessions", the answer is a refusal even if the write fails. */
async function recordNewSession(
    input: SessionTrackInput,
    device: DeviceDescription | null,
    now: Date
): Promise<"active" | "revoked"> {
    let covered = false;
    try {
        covered = await isCoveredByOthersRevocation(
            input.uid,
            input.sessionKey
        );
        await sessionRepository.createSeen({
            uid: input.uid,
            sessionKey: input.sessionKey,
            at: now,
            device,
            revokedAt: covered ? now : null,
        });
    } catch (error) {
        logEvent("auth", "session-touch-failed", { reason: reasonOf(error) });
    }
    return covered ? "revoked" : "active";
}

/**
 * Called on every authenticated request. Answers whether the session was ended from
 * another device, records it on first contact and moves its last use forward at most once
 * per activity window.
 *
 * A failed read lets the request through. The guard reads the profile from the same
 * Firestore right after, so an outage fails the request anyway; refusing here would turn
 * a blip into every user being signed out.
 */
export async function trackSession(
    input: SessionTrackInput
): Promise<"active" | "revoked"> {
    const now = input.now ?? new Date();
    const cacheKey = sessionCacheKey(input.uid, input.sessionKey);
    const cached = guardCache.session.get(cacheKey);
    let record: SessionRecord | null = cached ?? null;
    try {
        record ??= await sessionRepository.findByUidAndKey(
            input.uid,
            input.sessionKey
        );
    } catch (error) {
        logEvent("auth", "session-check-failed", { reason: reasonOf(error) });
        return "active";
    }

    if (record?.revokedAt) {
        return "revoked";
    }

    const device = describeUserAgent(input.userAgent);
    if (!record) {
        return await recordNewSession(input, device, now);
    }

    await cacheTouchedSession({
        cacheKey,
        record,
        fromCache: cached !== undefined,
        device,
        now,
    });
    return "active";
}
