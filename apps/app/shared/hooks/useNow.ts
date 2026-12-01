import { useEffect, useState } from "react";

/** The current time in ms, re-read every `tickMs`; `null` reads it once and stops. */
export function useNow(tickMs: number | null): number {
    const [now, setNow] = useState(() => Date.now());

    useEffect(() => {
        if (tickMs === null) {
            return;
        }
        setNow(Date.now());
        const timer = setInterval(() => setNow(Date.now()), tickMs);
        return () => clearInterval(timer);
    }, [tickMs]);

    return now;
}
