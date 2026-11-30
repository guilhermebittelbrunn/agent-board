import { FIRESTORE_QUOTA_EXCEEDED } from "@repo/kanban-contract";
import type { AuthMePayload } from "@repo/sdk/src/actions/auth/action";
import { redirect } from "next/navigation";
import { cache } from "react";
import { apiErrorCodeOf } from "@/shared/lib/apiErrorCode";
import { getServerApiClient } from "./apiServerClient";

export type AppSessionUser = AuthMePayload;

/** The API could not check the session because Firestore ran out of its daily quota. */
const UNAVAILABLE = "unavailable";

const resolveAppSession = cache(
    async (): Promise<AppSessionUser | typeof UNAVAILABLE | null> => {
        const client = await getServerApiClient();
        if (!client) {
            return null;
        }

        try {
            const me = await client.authApi.me();
            if (typeof me.uid !== "string") {
                return null;
            }
            return me;
        } catch (error) {
            return apiErrorCodeOf(error) === FIRESTORE_QUOTA_EXCEEDED
                ? UNAVAILABLE
                : null;
        }
    }
);

/**
 * Current user from the API `/auth/me` using the httpOnly Firebase ID token cookie,
 * resolved through the SDK (`authApi.me`). Deduplicated per request when used from
 * layouts (e.g. session + admin).
 */
export const getAppSessionUser = cache(
    async (): Promise<AppSessionUser | null> => {
        const session = await resolveAppSession();
        return session === UNAVAILABLE ? null : session;
    }
);

export async function requireSession(locale: string): Promise<AppSessionUser> {
    const session = await resolveAppSession();
    if (session === UNAVAILABLE) {
        redirect(`/${locale}/unavailable`);
    }
    if (!session) {
        redirect(`/${locale}/sign-in`);
    }
    return session;
}
