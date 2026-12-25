import { after } from "next/server";

/**
 * After the response when inside a request; right away (not awaited) in a script or a test.
 * The task must not throw: it runs with nobody left to hear the error.
 */
export function runAfterResponse(task: () => Promise<void>): void {
    try {
        after(task);
    } catch {
        task();
    }
}
