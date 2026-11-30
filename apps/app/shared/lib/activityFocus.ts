/** Without pointer, keyboard, wheel, scroll or touch for this long, polling pauses. */
export const IDLE_AFTER_MS = 300_000;

const ACTIVITY_EVENTS = [
    "pointerdown",
    "pointermove",
    "keydown",
    "wheel",
    "scroll",
    "touchstart",
] as const;

/**
 * A `focusManager` listener for React Query: the page counts as focused only while the tab is
 * visible, the window has focus and the person did something in the last `idleAfterMs`.
 * Queries with `refetchIntervalInBackground: false` stop polling otherwise, and the ones with
 * `refetchOnWindowFocus` read once when the person comes back.
 */
export function createActivityFocusListener({
    idleAfterMs = IDLE_AFTER_MS,
}: {
    idleAfterMs?: number;
} = {}) {
    return (setFocused: (focused?: boolean) => void) => {
        let lastActivity = Date.now();
        let idle = false;
        let idleTimer: ReturnType<typeof setTimeout> | undefined;

        const isFocused = () =>
            document.visibilityState === "visible" &&
            document.hasFocus() &&
            !idle;
        const report = () => setFocused(isFocused());

        // Pointer moves arrive by the dozen, so an event only stamps the time and the timer
        // checks the stamp when it fires, instead of being rearmed on every event.
        const armIdleTimer = (delay: number) => {
            clearTimeout(idleTimer);
            idleTimer = setTimeout(() => {
                const quietFor = Date.now() - lastActivity;
                if (quietFor >= idleAfterMs) {
                    idle = true;
                    report();
                } else {
                    armIdleTimer(idleAfterMs - quietFor);
                }
            }, delay);
        };

        const onActivity = () => {
            lastActivity = Date.now();
            if (idle) {
                idle = false;
                armIdleTimer(idleAfterMs);
                report();
            }
        };
        const onFocusChange = () => {
            onActivity();
            report();
        };

        for (const event of ACTIVITY_EVENTS) {
            window.addEventListener(event, onActivity, { passive: true });
        }
        window.addEventListener("focus", onFocusChange);
        window.addEventListener("blur", report);
        document.addEventListener("visibilitychange", onFocusChange);
        armIdleTimer(idleAfterMs);

        return () => {
            clearTimeout(idleTimer);
            for (const event of ACTIVITY_EVENTS) {
                window.removeEventListener(event, onActivity);
            }
            window.removeEventListener("focus", onFocusChange);
            window.removeEventListener("blur", report);
            document.removeEventListener("visibilitychange", onFocusChange);
        };
    };
}
