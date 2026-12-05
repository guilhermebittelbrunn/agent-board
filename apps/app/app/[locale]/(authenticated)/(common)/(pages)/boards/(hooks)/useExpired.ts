import { useEffect, useState } from "react";

// setTimeout fires at once for a delay above 2^31 - 1 ms (about 24.8 days).
const MAX_TIMEOUT_MS = 2_147_483_647;

/** Whether `expiresAt` has passed. One timer fires at the expiry, instead of a clock ticking every second. */
export function useExpired(expiresAt: string | null): boolean {
    const [expiredAt, setExpiredAt] = useState<string | null>(null);

    useEffect(() => {
        const delay =
            expiresAt === null
                ? Number.NaN
                : Date.parse(expiresAt) - Date.now();
        if (Number.isNaN(delay) || delay > MAX_TIMEOUT_MS) {
            return;
        }
        const timer = setTimeout(
            () => setExpiredAt(expiresAt),
            Math.max(0, delay)
        );
        return () => clearTimeout(timer);
    }, [expiresAt]);

    return expiresAt !== null && expiredAt === expiresAt;
}
