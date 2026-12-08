import type { UserDTO } from "@repo/sdk/src/types";
import type { BoardMemberRecord } from "../mappers/board-member.mapper";
import type { SessionRecord } from "../mappers/session.mapper";

/**
 * How long a guard trusts what it read, per instance. Another instance may keep serving a
 * revoked session, a removed member or an old role for this long.
 */
export const GUARD_CACHE_TTL_MS = 60_000;

export type TtlCache<V> = {
    get(key: string): V | undefined;
    set(key: string, value: V): void;
    delete(key: string): void;
    deleteWhere(matches: (value: V, key: string) => boolean): void;
    clear(): void;
};

/** Past `maxEntries`, the entry written longest ago goes first, expired or not. */
export function createTtlCache<V>(
    ttlMs: number,
    now: () => number = () => Date.now(),
    maxEntries = Number.POSITIVE_INFINITY
): TtlCache<V> {
    const entries = new Map<string, { value: V; expiresAt: number }>();

    return {
        get(key) {
            const entry = entries.get(key);
            if (!entry) {
                return;
            }
            if (entry.expiresAt <= now()) {
                entries.delete(key);
                return;
            }
            return entry.value;
        },
        set(key, value) {
            entries.delete(key);
            entries.set(key, { value, expiresAt: now() + ttlMs });
            if (entries.size > maxEntries) {
                const oldest = entries.keys().next().value;
                if (oldest !== undefined) {
                    entries.delete(oldest);
                }
            }
        },
        delete(key) {
            entries.delete(key);
        },
        deleteWhere(matches) {
            for (const [key, entry] of entries) {
                if (matches(entry.value, key)) {
                    entries.delete(key);
                }
            }
        },
        clear() {
            entries.clear();
        },
    };
}

export const sessionCacheKey = (uid: string, sessionKey: string) =>
    `${uid}#${sessionKey}`;
export const memberCacheKey = (boardId: string, githubId: string) =>
    `${boardId}#${githubId}`;

/** Only what was found is kept: a missing profile or member is read again every time. */
export const guardCache = {
    session: createTtlCache<SessionRecord>(GUARD_CACHE_TTL_MS),
    profile: createTtlCache<UserDTO>(GUARD_CACHE_TTL_MS),
    member: createTtlCache<BoardMemberRecord>(GUARD_CACHE_TTL_MS),
};

export function invalidateSessionsOf(uid: string): void {
    guardCache.session.deleteWhere((session) => session.uid === uid);
}

export function invalidateProfile(profileId: string): void {
    guardCache.profile.deleteWhere((profile) => profile.id === profileId);
}

export function invalidateMember(memberId: string): void {
    guardCache.member.deleteWhere((member) => member.id === memberId);
}

export function resetGuardCache(): void {
    guardCache.session.clear();
    guardCache.profile.clear();
    guardCache.member.clear();
}
