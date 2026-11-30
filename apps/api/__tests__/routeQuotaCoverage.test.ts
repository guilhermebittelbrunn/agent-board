import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const APP_ROOT = path.resolve(__dirname, "../app");
const MIN_EXPECTED_HANDLERS = 50;
const HANDLER_EXPORT =
    /^export (?:const|async function|function) (GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\b(.*)$/gm;
/** Each of these wraps its handler in `withFirestoreQuota`. */
const QUOTA_AWARE_WRAPPERS = [
    "requireSessionApi",
    "requireBoardApi",
    "requireRunnerApi",
    "requireRunnerToken",
    "requireAgentApi",
    "withFirestoreQuota",
];
/** Handlers that never read Firestore, so they have no quota to run out of. */
const NO_FIRESTORE = new Set([
    "(routes)/health/route.ts GET",
    "(routes)/health/ready/route.ts GET",
    "(routes)/mcp/route.ts GET",
    "(routes)/mcp/route.ts DELETE",
    "[[...path]]/route.ts GET",
    "[[...path]]/route.ts POST",
    "[[...path]]/route.ts PUT",
    "[[...path]]/route.ts PATCH",
    "[[...path]]/route.ts DELETE",
]);

const routeFiles = (): string[] =>
    readdirSync(APP_ROOT, { recursive: true, encoding: "utf8" })
        .filter((file) => path.basename(file) === "route.ts")
        .map((file) => file.split(path.sep).join("/"));

/**
 * A route that reads Firestore outside these wrappers answers an exhausted quota with an
 * empty 500, which is what the service unavailable page exists to replace.
 */
describe("Firestore quota on every route", () => {
    const handlers = routeFiles().flatMap((file) =>
        [
            ...readFileSync(path.join(APP_ROOT, file), "utf8").matchAll(
                HANDLER_EXPORT
            ),
        ].map(([, method, rest]) => ({
            id: `${file} ${method}`,
            rest: rest ?? "",
        }))
    );

    it("finds the route handlers", () => {
        expect(handlers.length).toBeGreaterThan(MIN_EXPECTED_HANDLERS);
    });

    it("wraps every handler that reads Firestore", () => {
        const unwrapped = handlers
            .filter((handler) => !NO_FIRESTORE.has(handler.id))
            .filter(
                (handler) =>
                    !QUOTA_AWARE_WRAPPERS.some((wrapper) =>
                        handler.rest.includes(wrapper)
                    )
            )
            .map((handler) => handler.id);

        expect(unwrapped).toEqual([]);
    });

    it("keeps the exception list honest", () => {
        const ids = new Set(handlers.map((handler) => handler.id));

        expect([...NO_FIRESTORE].filter((id) => !ids.has(id))).toEqual([]);
    });
});
