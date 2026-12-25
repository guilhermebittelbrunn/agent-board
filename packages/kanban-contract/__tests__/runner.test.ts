/** biome-ignore-all lint/style/noMagicNumbers: counts and sizes are the fixtures of these cases; naming each one would hide what the case proves. */
import { describe, expect, it } from "vitest";
import { RUN_END_REASONS, STAGE_EXECUTOR_KINDS } from "../src/run";
import {
    endReasonOfRunnerExit,
    formatRunnerCode,
    MAX_RUNNER_VERSION_LENGTH,
    RUNNER_CLAIM_GRACE_MS,
    RUNNER_HEARTBEAT_MS,
    RUNNER_IDLE_POLL_MS,
    RUNNER_MAX_SLOTS,
    RUNNER_ONLINE_WINDOW_MS,
    RUNNER_POLL_MS,
    type RunnerHealth,
    runnerClaimSchema,
    runnerFinishSchema,
    runnerHealthBlocksWork,
    runnerHealthIssues,
    runnerHealthSchema,
    runnerHeartbeatSchema,
    runnerRegisterSchema,
} from "../src/runner";

const TOO_LONG_NAME = 41;

describe("runnerRegisterSchema", () => {
    it("normalizes a code typed in lower case with the dash", () => {
        const parsed = runnerRegisterSchema.parse({
            code: " kq7m-4xpd ",
            name: "macbook-gui",
        });
        expect(parsed.code).toBe("KQ7M4XPD");
    });

    it("refuses letters outside the alphabet", () => {
        for (const code of [
            "KQ7M-4XPI",
            "KQ7M-4XPL",
            "OQ7M-4XPD",
            "UQ7M-4XPD",
        ]) {
            expect(
                runnerRegisterSchema.safeParse({ code, name: "m" }).success
            ).toBe(false);
        }
    });

    it("refuses a code of the wrong length", () => {
        expect(
            runnerRegisterSchema.safeParse({ code: "KQ7M-4XP", name: "m" })
                .success
        ).toBe(false);
    });

    it("refuses a name with a space or a slash", () => {
        for (const name of ["mac book", "a/b", "", "x".repeat(TOO_LONG_NAME)]) {
            expect(
                runnerRegisterSchema.safeParse({ code: "KQ7M4XPD", name })
                    .success
            ).toBe(false);
        }
    });
});

describe("runner finish and heartbeat", () => {
    it("refuses negative turns and an unknown exit", () => {
        expect(runnerHeartbeatSchema.safeParse({ turns: -1 }).success).toBe(
            false
        );
        expect(
            runnerFinishSchema.safeParse({
                turns: 1,
                durationMs: 10,
                exit: "crashed",
            }).success
        ).toBe(false);
        expect(
            runnerFinishSchema.safeParse({
                turns: -1,
                durationMs: 10,
                exit: "exited",
            }).success
        ).toBe(false);
    });

    it("refuses a session id that could carry markdown", () => {
        expect(
            runnerFinishSchema.safeParse({
                turns: 1,
                durationMs: 10,
                exit: "exited",
                sessionId: "abc`) [x](http://evil)",
            }).success
        ).toBe(false);
    });

    it("accepts worktreeKept and a body without it", () => {
        const base = { turns: 3, durationMs: 10, exit: "turn_limit" } as const;
        expect(
            runnerFinishSchema.parse({ ...base, worktreeKept: true })
                .worktreeKept
        ).toBe(true);
        expect(runnerFinishSchema.parse(base).worktreeKept).toBeUndefined();
    });

    it("accepts a finished run", () => {
        expect(
            runnerFinishSchema.parse({
                turns: 84,
                durationMs: 720_000,
                exit: "exited",
                sessionId: "0b6f1c2e-0000-4000-8000-000000000000",
            }).exit
        ).toBe("exited");
    });

    it("keeps whether the session ran in the sandbox, and accepts a runner that does not say", () => {
        const finished = { turns: 3, durationMs: 1000, exit: "exited" };
        expect(
            runnerFinishSchema.parse({ ...finished, sandboxed: true }).sandboxed
        ).toBe(true);
        expect(runnerFinishSchema.parse(finished).sandboxed).toBeUndefined();
        expect(
            runnerFinishSchema.safeParse({ ...finished, sandboxed: "yes" })
                .success
        ).toBe(false);
    });
});

describe("permissionDenials", () => {
    const finished = { turns: 1, durationMs: 1, exit: "exited" };

    it("is optional and keeps a valid count", () => {
        expect(
            runnerHeartbeatSchema.parse({ turns: 1 }).permissionDenials
        ).toBeUndefined();
        expect(
            runnerHeartbeatSchema.parse({ turns: 1, permissionDenials: 3 })
                .permissionDenials
        ).toBe(3);
        expect(
            runnerFinishSchema.parse({ ...finished, permissionDenials: 2 })
                .permissionDenials
        ).toBe(2);
    });

    it("turns a bad value into undefined without refusing the body", () => {
        for (const bad of [-1, "3", 1.5]) {
            const heartbeat = runnerHeartbeatSchema.safeParse({
                turns: 1,
                permissionDenials: bad,
            });
            expect(heartbeat.success).toBe(true);
            expect(heartbeat.data?.permissionDenials).toBeUndefined();
            const finish = runnerFinishSchema.safeParse({
                ...finished,
                permissionDenials: bad,
            });
            expect(finish.success).toBe(true);
            expect(finish.data?.permissionDenials).toBeUndefined();
        }
    });
});

describe("runner kinds and reasons", () => {
    it("knows the local executor and the no_runner reason", () => {
        expect(STAGE_EXECUTOR_KINDS).toContain("local");
        expect(RUN_END_REASONS).toContain("no_runner");
        expect(RUN_END_REASONS).toContain("no_credential");
    });

    it("formats a code in two groups", () => {
        expect(formatRunnerCode("KQ7M4XPD")).toBe("KQ7M-4XPD");
    });
});

describe("runner intervals", () => {
    it("keeps an idle runner online between two polls", () => {
        expect(RUNNER_ONLINE_WINDOW_MS).toBeGreaterThan(RUNNER_IDLE_POLL_MS);
    });

    it("lets an idle runner claim a run before it closes with no_runner", () => {
        expect(RUNNER_CLAIM_GRACE_MS).toBeGreaterThan(RUNNER_IDLE_POLL_MS);
    });

    it("polls more often than it backs off", () => {
        expect(RUNNER_POLL_MS).toBeLessThan(RUNNER_IDLE_POLL_MS);
        expect(RUNNER_HEARTBEAT_MS).toBeLessThanOrEqual(RUNNER_POLL_MS);
    });
});

const TOO_MANY_SLOTS = RUNNER_MAX_SLOTS + 1;
const FRACTIONAL_SLOTS = 1.5;
const NEGATIVE_SLOTS = -1;

describe("runnerClaimSchema", () => {
    it("reads an empty poll, from a runner older than the report, as card stages only", () => {
        expect(runnerClaimSchema.parse({})).toEqual({
            version: null,
            kinds: ["card"],
            health: null,
            slots: 1,
            verifies: false,
            liveMessages: false,
        });
    });

    it("keeps the version and kinds a runner reports, once each", () => {
        expect(
            runnerClaimSchema.parse({
                version: " abc1234 ",
                kinds: ["card", "discovery", "card"],
            })
        ).toEqual({
            version: "abc1234",
            kinds: ["card", "discovery"],
            health: null,
            slots: 1,
            verifies: false,
            liveMessages: false,
        });
    });

    it.each([1, 2, RUNNER_MAX_SLOTS])("accepts %s slots", (slots) => {
        expect(runnerClaimSchema.parse({ slots }).slots).toBe(slots);
    });

    it.each([0, TOO_MANY_SLOTS, FRACTIONAL_SLOTS, "2", NEGATIVE_SLOTS])(
        "refuses slots %s",
        (slots) => {
            expect(runnerClaimSchema.safeParse({ slots }).success).toBe(false);
        }
    );

    it("keeps what a runner says about running the verification", () => {
        expect(runnerClaimSchema.parse({ verifies: true }).verifies).toBe(true);
    });

    it("refuses a heartbeat whose measurement is malformed", () => {
        const verification = {
            status: "failed",
            exitCode: 1,
            durationMs: 10,
            failures: 1,
            output: "x",
        };

        expect(
            runnerHeartbeatSchema.safeParse({ turns: 1, verification }).success
        ).toBe(true);
        expect(
            runnerHeartbeatSchema.safeParse({
                turns: 1,
                verification: { ...verification, status: "skipped" },
            }).success
        ).toBe(false);
    });

    it("refuses a kind the board does not know or an empty list", () => {
        expect(runnerClaimSchema.safeParse({ kinds: ["deploy"] }).success).toBe(
            false
        );
        expect(runnerClaimSchema.safeParse({ kinds: [] }).success).toBe(false);
    });
});

const NOW = new Date("2026-12-02T12:00:00.000Z");

const readyHealth = (): RunnerHealth => ({
    claude: { installed: true, version: "2.1.321 (Claude Code)" },
    login: { status: "valid", kind: "long_lived_token", expiresAt: null },
    git: { installed: true, version: "git version 2.47.1" },
    gh: { installed: true, authenticated: true },
    node: { version: "v22.12.0" },
});

describe("runnerClaimSchema health", () => {
    it("keeps the health report a runner sends", () => {
        const health = readyHealth();
        expect(runnerClaimSchema.parse({ health }).health).toEqual(health);
    });

    it("turns a malformed report into null instead of refusing the poll", () => {
        const parsed = runnerClaimSchema.safeParse({
            version: "abc",
            health: { claude: { installed: "yes" } },
        });
        expect(parsed.success).toBe(true);
        expect(parsed.data?.health).toBeNull();
        expect(parsed.data?.version).toBe("abc");
    });

    it("turns a version longer than the limit into null", () => {
        const health = readyHealth();
        health.git.version = "x".repeat(MAX_RUNNER_VERSION_LENGTH + 1);
        expect(runnerClaimSchema.parse({ health }).health).toBeNull();
    });

    it("drops keys the report does not name", () => {
        const parsed = runnerHealthSchema.parse({
            ...readyHealth(),
            email: "someone@example.com",
            login: { ...readyHealth().login, token: "secret" },
        });
        expect(parsed).toEqual(readyHealth());
    });
});

describe("runnerHealthIssues", () => {
    it("lists nothing for a machine that is ready", () => {
        expect(runnerHealthIssues(readyHealth(), NOW)).toEqual([]);
    });

    it("warns about an interactive login", () => {
        const health = readyHealth();
        health.login.kind = "interactive";
        expect(runnerHealthIssues(health, NOW)).toEqual(["login_interactive"]);
    });

    it("reports an invalid login and one whose date passed", () => {
        const invalid = readyHealth();
        invalid.login = { status: "invalid", kind: "none", expiresAt: null };
        expect(runnerHealthIssues(invalid, NOW)).toEqual(["login_invalid"]);
        const ended = readyHealth();
        ended.login = {
            status: "valid",
            kind: "interactive",
            expiresAt: "2026-12-02T11:59:59.000Z",
        };
        expect(runnerHealthIssues(ended, NOW)).toEqual(["login_invalid"]);
    });

    it("reports a missing Claude Code without also judging the login", () => {
        const health = readyHealth();
        health.claude = { installed: false, version: null };
        health.login = { status: "unknown", kind: "other", expiresAt: null };
        expect(runnerHealthIssues(health, NOW)).toEqual(["claude_missing"]);
    });

    it("reports git and gh problems", () => {
        const health = readyHealth();
        health.git = { installed: false, version: null };
        health.gh = { installed: true, authenticated: false };
        expect(runnerHealthIssues(health, NOW)).toEqual([
            "git_missing",
            "gh_unauthenticated",
        ]);
        health.gh = { installed: false, authenticated: false };
        expect(runnerHealthIssues(health, NOW)).toEqual([
            "git_missing",
            "gh_missing",
        ]);
    });
});

describe("runnerHealthBlocksWork", () => {
    it("does not block a runner that sent no report", () => {
        expect(runnerHealthBlocksWork(null, NOW)).toBe(false);
    });

    it("blocks on a missing Claude Code and on an invalid or ended login", () => {
        const missing = readyHealth();
        missing.claude = { installed: false, version: null };
        expect(runnerHealthBlocksWork(missing, NOW)).toBe(true);
        const invalid = readyHealth();
        invalid.login.status = "invalid";
        expect(runnerHealthBlocksWork(invalid, NOW)).toBe(true);
        const ended = readyHealth();
        ended.login.expiresAt = "2026-12-01T00:00:00.000Z";
        expect(runnerHealthBlocksWork(ended, NOW)).toBe(true);
    });

    it("does not block on an unknown login, an interactive login or a gh problem", () => {
        const unknown = readyHealth();
        unknown.login = { status: "unknown", kind: "other", expiresAt: null };
        expect(runnerHealthBlocksWork(unknown, NOW)).toBe(false);
        const interactive = readyHealth();
        interactive.login.kind = "interactive";
        expect(runnerHealthBlocksWork(interactive, NOW)).toBe(false);
        const noGh = readyHealth();
        noGh.gh = { installed: false, authenticated: false };
        expect(runnerHealthBlocksWork(noGh, NOW)).toBe(false);
    });
});

describe("endReasonOfRunnerExit", () => {
    it("tells an outdated runner and a turn limit from other failures", () => {
        expect(endReasonOfRunnerExit("rejected")).toBe("runner_outdated");
        expect(endReasonOfRunnerExit("turn_limit")).toBe("turn_limit");
        expect(endReasonOfRunnerExit("usage_limited")).toBe("usage_limited");
        expect(endReasonOfRunnerExit("sandbox_unavailable")).toBe(
            "sandbox_unavailable"
        );
        expect(endReasonOfRunnerExit("error")).toBe("agent");
        expect(endReasonOfRunnerExit(undefined)).toBe("agent");
    });
});

describe("session batch in heartbeat and finish", () => {
    const malformed = { events: [{ seq: 0, kind: "tool" }] };

    it("turns a malformed session into undefined without refusing the turns", () => {
        const heartbeat = runnerHeartbeatSchema.safeParse({
            turns: 3,
            session: malformed,
        });
        expect(heartbeat.success).toBe(true);
        expect(heartbeat.data).toEqual({ turns: 3, session: undefined });

        const finish = runnerFinishSchema.safeParse({
            turns: 3,
            durationMs: 10,
            exit: "exited",
            session: malformed,
        });
        expect(finish.success).toBe(true);
        expect(finish.data?.session).toBeUndefined();
    });

    it("keeps a valid session", () => {
        const session = {
            events: [
                {
                    seq: 1,
                    at: "2026-12-03T13:20:05.120Z",
                    kind: "text",
                    text: "ok",
                },
            ],
        };
        expect(
            runnerHeartbeatSchema.parse({ turns: 1, session }).session
        ).toEqual(session);
    });
});

describe("live messages of a runner", () => {
    it("takes the announcement of the claim and leaves an old runner without it", () => {
        expect(
            runnerClaimSchema.parse({ liveMessages: true }).liveMessages
        ).toBe(true);
        expect(runnerClaimSchema.parse({}).liveMessages).toBeFalsy();
    });
});
