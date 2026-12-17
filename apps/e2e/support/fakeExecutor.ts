import { execFileSync } from "node:child_process";
import path from "node:path";
import { APPS_ROOT } from "./paths";
import { buildStackEnv } from "./stackEnv";

/** What a run of the fake executor reports; `silent` never reports. */
export type FakeOutcome =
    | "success"
    | "needs_input"
    | "needs_rework"
    | "failed"
    | "discarded"
    | "silent";

// Runs the script directly instead of `pnpm --filter api fake-executor`, whose
// --env-file-if-exists would load the local apps/api/.env.
const runFakeExecutor = (args: string[]) =>
    execFileSync(process.execPath, ["scripts/fake-executor.mjs", ...args], {
        cwd: path.join(APPS_ROOT, "api"),
        env: { ...process.env, ...buildStackEnv("api") },
        stdio: "pipe",
    });

/** The outcomes the card's next runs report, in order; after them every run succeeds. */
export const scriptOutcomes = (
    boardId: string,
    slug: string,
    outcomes: FakeOutcome[]
) => runFakeExecutor(["script", boardId, slug, ...outcomes]);

/** Lets the card's scheduled retry start on the next board read. */
export const releaseRetry = (boardId: string, slug: string) =>
    runFakeExecutor(["due", boardId, slug]);
