import type { RunnerHealth } from "@repo/kanban-contract";
import { describe, expect, it, vi } from "vitest";
import {
    BLOCKED_RECHECK_MS,
    blocksWork,
    CLOCK_GAP_MS,
    checkHealth,
    createHealthMonitor,
    describeHealth,
    HEALTH_INTERVAL_MS,
    type HealthDeps,
    loginOf,
    MAX_REPORTED_TEXT,
} from "../src/health.ts";

const BLOCKS = 5;
const NOW = Date.parse("2026-12-02T12:00:00.000Z");
const FUTURE = "2026-12-11T07:15:31.364Z";
const PAST = "2026-12-01T07:15:31.364Z";
const EMAIL = "someone@example.com";

const authJson = (fields: Record<string, unknown>) =>
    JSON.stringify({
        email: EMAIL,
        orgId: "org-1",
        orgName: "Acme",
        ...fields,
    });

type Reply = { code: number; stdout?: string; stderr?: string };

function depsWith(replies: Record<string, Reply>): HealthDeps {
    return {
        nodeVersion: "v22.12.0",
        now: () => NOW,
        exec: (file, args) => {
            const reply = replies[[file, ...args].join(" ")] ?? { code: 1 };
            return Promise.resolve({
                code: reply.code,
                stdout: reply.stdout ?? "",
                stderr: reply.stderr ?? "",
            });
        },
    };
}

const healthyReplies = (auth: Reply): Record<string, Reply> => ({
    "claude --version": { code: 0, stdout: "2.1.321 (Claude Code)\n" },
    "claude auth status --json": auth,
    "git --version": { code: 0, stdout: "git version 2.47.1\n" },
    "gh --version": { code: 0, stdout: "gh version 2.60.0\n" },
    "gh auth status": { code: 0 },
});

describe("loginOf", () => {
    it("reads each auth method the CLI reports", () => {
        expect(
            loginOf(
                authJson({
                    loggedIn: true,
                    authMethod: "claude.ai",
                    loginExpiresAt: FUTURE,
                }),
                NOW
            )
        ).toEqual({ status: "valid", kind: "interactive", expiresAt: FUTURE });
        expect(
            loginOf(
                authJson({
                    loggedIn: true,
                    authMethod: "oauth_token",
                    loginExpiresAt: null,
                }),
                NOW
            )
        ).toEqual({
            status: "valid",
            kind: "long_lived_token",
            expiresAt: null,
        });
        expect(
            loginOf(authJson({ loggedIn: true, authMethod: "api_key" }), NOW)
        ).toMatchObject({ status: "valid", kind: "api_key" });
        expect(
            loginOf(authJson({ loggedIn: true, authMethod: "bedrock" }), NOW)
        ).toMatchObject({ status: "valid", kind: "other" });
    });

    it("marks a signed-out CLI and an ended login as invalid", () => {
        expect(
            loginOf(authJson({ loggedIn: false, authMethod: "none" }), NOW)
        ).toEqual({ status: "invalid", kind: "none", expiresAt: null });
        expect(
            loginOf(
                authJson({
                    loggedIn: true,
                    authMethod: "claude.ai",
                    loginExpiresAt: PAST,
                }),
                NOW
            )
        ).toMatchObject({ status: "invalid", kind: "interactive" });
    });

    it("reports unknown when the output is not the JSON the runner expects", () => {
        for (const stdout of [
            "",
            "not json",
            "{}",
            '{"loggedIn":"yes"}',
            "null",
        ]) {
            expect(loginOf(stdout, NOW)).toEqual({
                status: "unknown",
                kind: "other",
                expiresAt: null,
            });
        }
    });
});

describe("checkHealth", () => {
    it("collects the five blocks and leaves e-mail and organization out", async () => {
        const health = await checkHealth(
            depsWith(
                healthyReplies({
                    code: 0,
                    stdout: authJson({
                        loggedIn: true,
                        authMethod: "claude.ai",
                        loginExpiresAt: FUTURE,
                    }),
                })
            ),
            "claude"
        );

        expect(health).toEqual({
            claude: { installed: true, version: "2.1.321 (Claude Code)" },
            login: { status: "valid", kind: "interactive", expiresAt: FUTURE },
            git: { installed: true, version: "git version 2.47.1" },
            gh: { installed: true, authenticated: true },
            node: { version: "v22.12.0" },
        });
        const serialized = JSON.stringify(health);
        expect(serialized).not.toContain(EMAIL);
        expect(serialized).not.toContain("Acme");
        expect(describeHealth(health, NOW).join("\n")).not.toContain(EMAIL);
    });

    it("reads the JSON of a signed-out CLI even though it exits 1", async () => {
        const health = await checkHealth(
            depsWith(
                healthyReplies({
                    code: 1,
                    stdout: authJson({ loggedIn: false, authMethod: "none" }),
                })
            ),
            "claude"
        );
        expect(health.login.status).toBe("invalid");
        expect(blocksWork(health, NOW)).toBe(true);
    });

    it("reports a missing Claude Code and skips the login", async () => {
        const exec = vi.fn((file: string, args: string[]) =>
            depsWith({
                "git --version": { code: 0, stdout: "git version 2" },
            }).exec(file, args, 1)
        );
        const health = await checkHealth(
            { exec, nodeVersion: "v22", now: () => NOW },
            "claude"
        );
        expect(health.claude).toEqual({ installed: false, version: null });
        expect(health.gh).toEqual({ installed: false, authenticated: false });
        expect(exec).not.toHaveBeenCalledWith(
            "claude",
            ["auth", "status", "--json"],
            expect.anything()
        );
        expect(blocksWork(health, NOW)).toBe(true);
    });

    it("reports gh installed but signed out as a warning only", async () => {
        const replies = healthyReplies({
            code: 0,
            stdout: authJson({ loggedIn: true, authMethod: "oauth_token" }),
        });
        replies["gh auth status"] = { code: 1 };
        const health = await checkHealth(depsWith(replies), "claude");
        expect(health.gh).toEqual({ installed: true, authenticated: false });
        expect(blocksWork(health, NOW)).toBe(false);
    });

    it("cuts a version longer than the board accepts", async () => {
        const replies = healthyReplies({
            code: 0,
            stdout: authJson({ loggedIn: true, authMethod: "oauth_token" }),
        });
        replies["git --version"] = {
            code: 0,
            stdout: "g".repeat(MAX_REPORTED_TEXT + 1),
        };
        const health = await checkHealth(depsWith(replies), "claude");
        expect(health.git.version).toHaveLength(MAX_REPORTED_TEXT);
    });

    it("does not run Claude in test mode and does not block on login", async () => {
        const exec = vi.fn((file: string, args: string[]) =>
            depsWith(healthyReplies({ code: 0 })).exec(file, args, 1)
        );
        const health = await checkHealth(
            { exec, nodeVersion: "v22", now: () => NOW },
            null
        );
        expect(exec.mock.calls.some(([file]) => file === "claude")).toBe(false);
        expect(health.login.status).toBe("unknown");
        expect(blocksWork(health, NOW)).toBe(false);
    });
});

describe("describeHealth", () => {
    const ready: RunnerHealth = {
        claude: { installed: true, version: "2.1.321 (Claude Code)" },
        login: { status: "valid", kind: "interactive", expiresAt: FUTURE },
        git: { installed: true, version: "git version 2.47.1" },
        gh: { installed: true, authenticated: false },
        node: { version: "v22.12.0" },
    };

    it("writes one line per block, with the interactive deadline and the gh warning", () => {
        const lines = describeHealth(ready, NOW);
        expect(lines).toHaveLength(BLOCKS);
        expect(lines[0]).toContain("2.1.321");
        expect(lines[1]).toContain("interativo");
        expect(lines[1]).toContain("setup-token");
        expect(lines[3]).toContain("gh auth login");
        expect(lines[4]).toContain("v22.12.0");
    });

    it("says what is missing", () => {
        const lines = describeHealth(
            {
                ...ready,
                claude: { installed: false, version: null },
                login: { status: "unknown", kind: "other", expiresAt: null },
                git: { installed: false, version: null },
                gh: { installed: false, authenticated: false },
            },
            NOW
        );
        expect(lines[0]).toContain("não encontrado");
        expect(lines[2]).toContain("não encontrado");
        expect(lines[3]).toContain("não encontrado");
    });
});

describe("createHealthMonitor", () => {
    const base: RunnerHealth = {
        claude: { installed: true, version: "2" },
        login: { status: "valid", kind: "long_lived_token", expiresAt: null },
        git: { installed: true, version: "g" },
        gh: { installed: true, authenticated: true },
        node: { version: "v22" },
    };
    const blocked: RunnerHealth = {
        ...base,
        login: { status: "invalid", kind: "none", expiresAt: null },
    };

    function setup(sequence: RunnerHealth[]) {
        let clock = 0;
        let call = 0;
        const check = vi.fn(() => {
            const next = sequence[Math.min(call, sequence.length - 1)];
            call += 1;
            return Promise.resolve(next);
        });
        const log = vi.fn();
        const monitor = createHealthMonitor({ check, now: () => clock, log });
        return {
            monitor,
            check,
            log,
            advance: (ms: number) => {
                clock += ms;
            },
        };
    }

    it("checks on the first call and holds the result", async () => {
        const { monitor, check } = setup([base]);
        expect(monitor.current()).toBeNull();
        await expect(monitor.refreshIfDue()).resolves.toEqual(base);
        expect(monitor.current()).toEqual(base);
        expect(check).toHaveBeenCalledTimes(1);
    });

    it("does not check again before the interval and checks after it", async () => {
        const { monitor, check, advance } = setup([base]);
        await monitor.refreshIfDue();
        const step = 120_000;
        for (
            let elapsed = step;
            elapsed < HEALTH_INTERVAL_MS;
            elapsed += step
        ) {
            advance(step);
            await monitor.refreshIfDue();
        }
        expect(check).toHaveBeenCalledTimes(1);
        advance(step);
        await monitor.refreshIfDue();
        expect(check).toHaveBeenCalledTimes(2);
    });

    it("checks again after a gap longer than the poll allows", async () => {
        const { monitor, check, advance } = setup([base]);
        await monitor.refreshIfDue();
        advance(CLOCK_GAP_MS);
        await monitor.refreshIfDue();
        expect(check).toHaveBeenCalledTimes(1);
        advance(CLOCK_GAP_MS + 1);
        await monitor.refreshIfDue();
        expect(check).toHaveBeenCalledTimes(2);
    });

    it("looks again every 5 minutes while blocked and recovers without a restart", async () => {
        const { monitor, check, advance, log } = setup([
            blocked,
            blocked,
            base,
        ]);
        await monitor.refreshIfDue();
        advance(BLOCKED_RECHECK_MS - 1);
        await monitor.refreshIfDue();
        expect(check).toHaveBeenCalledTimes(1);
        advance(1);
        await monitor.refreshIfDue();
        expect(check).toHaveBeenCalledTimes(2);
        advance(BLOCKED_RECHECK_MS);
        await expect(monitor.refreshIfDue()).resolves.toEqual(base);
        expect(blocksWork(monitor.current(), NOW)).toBe(false);
        const logged = log.mock.calls.map(([line]) => String(line));
        expect(
            logged.filter((line) => line.includes("não pega etapas"))
        ).toHaveLength(1);
    });

    it("logs the lines on the first check and only again when they change", async () => {
        const { monitor, log, advance } = setup([base, base, blocked]);
        await monitor.refreshIfDue();
        const first = log.mock.calls.length;
        expect(first).toBe(BLOCKS);
        advance(HEALTH_INTERVAL_MS);
        await monitor.refreshIfDue();
        expect(log.mock.calls.length).toBe(first);
        advance(HEALTH_INTERVAL_MS);
        await monitor.refreshIfDue();
        expect(log.mock.calls.length).toBeGreaterThan(first);
    });
});
