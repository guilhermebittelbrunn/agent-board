import {
    FIRESTORE_QUOTA_EXCEEDED as BOARD_QUOTA_CODE,
    RUN_KINDS as BOARD_RUN_KINDS,
    SANDBOX_DOMAIN as BOARD_SANDBOX_DOMAIN,
    USAGE_LIMIT_MAX_WAIT_MS as BOARD_USAGE_LIMIT_MAX_WAIT_MS,
    MAX_RUNNER_VERSION_LENGTH,
    MAX_SANDBOX_DOMAINS,
    RUNNER_HEALTH_INTERVAL_MS,
    RUNNER_HEARTBEAT_MS,
    RUNNER_IDLE_AFTER_MS,
    RUNNER_IDLE_POLL_MS,
    RUNNER_POLL_MS,
    type RunnerHealth,
    runnerHealthBlocksWork,
    SANDBOX_BASE_DOMAINS,
} from "@repo/kanban-contract";
import { describe, expect, it } from "vitest";
import { FIRESTORE_QUOTA_EXCEEDED, MAX_VERSION_LENGTH } from "../src/api.ts";
import {
    blocksWork,
    HEALTH_INTERVAL_MS,
    MAX_REPORTED_TEXT,
} from "../src/health.ts";
import { RUN_KINDS } from "../src/job.ts";
import { IDLE_AFTER_MS, IDLE_POLL_MS, POLL_MS } from "../src/poll.ts";
import { MAX_JOB_SANDBOX_DOMAINS, SANDBOX_DOMAIN } from "../src/sandbox.ts";
import { DEFAULT_HEARTBEAT_MS } from "../src/supervisor.ts";
import { USAGE_LIMIT_MAX_WAIT_MS } from "../src/usage-limit.ts";

describe("copies of the board contract", () => {
    it("polls and backs off on the intervals the board expects", () => {
        expect(POLL_MS).toBe(RUNNER_POLL_MS);
        expect(IDLE_POLL_MS).toBe(RUNNER_IDLE_POLL_MS);
        expect(IDLE_AFTER_MS).toBe(RUNNER_IDLE_AFTER_MS);
    });

    it("sends the heartbeat on the interval the board expects", () => {
        expect(DEFAULT_HEARTBEAT_MS).toBe(RUNNER_HEARTBEAT_MS);
    });

    it("recognizes the board's quota error code", () => {
        expect(FIRESTORE_QUOTA_EXCEEDED).toBe(BOARD_QUOTA_CODE);
    });

    it("sends a version no longer than the board accepts", () => {
        expect(MAX_VERSION_LENGTH).toBe(MAX_RUNNER_VERSION_LENGTH);
    });

    it("trusts a reset time only as far ahead as the board waits", () => {
        expect(USAGE_LIMIT_MAX_WAIT_MS).toBe(BOARD_USAGE_LIMIT_MAX_WAIT_MS);
    });

    it("accepts the run kinds the board dispatches", () => {
        expect([...RUN_KINDS]).toEqual([...BOARD_RUN_KINDS]);
    });

    it("accepts the same sandbox domains as the board", () => {
        expect(SANDBOX_DOMAIN.source).toBe(BOARD_SANDBOX_DOMAIN.source);
        expect(SANDBOX_DOMAIN.flags).toBe(BOARD_SANDBOX_DOMAIN.flags);
    });

    it("takes every sandbox domain the board can send in a job", () => {
        expect(MAX_JOB_SANDBOX_DOMAINS).toBeGreaterThanOrEqual(
            MAX_SANDBOX_DOMAINS + SANDBOX_BASE_DOMAINS.length
        );
    });

    it("checks the machine on the interval the board expects", () => {
        expect(HEALTH_INTERVAL_MS).toBe(RUNNER_HEALTH_INTERVAL_MS);
    });

    it("cuts reported text at the length the board accepts", () => {
        expect(MAX_REPORTED_TEXT).toBe(MAX_RUNNER_VERSION_LENGTH);
    });

    it("blocks work for the same reports as the board", () => {
        const base: RunnerHealth = {
            claude: { installed: true, version: "2" },
            login: {
                status: "valid",
                kind: "long_lived_token",
                expiresAt: null,
            },
            git: { installed: true, version: "g" },
            gh: { installed: true, authenticated: true },
            node: { version: "v22" },
        };
        const now = new Date("2026-12-02T12:00:00.000Z");
        const table: Array<RunnerHealth | null> = [
            null,
            base,
            { ...base, claude: { installed: false, version: null } },
            { ...base, login: { ...base.login, status: "invalid" } },
            { ...base, login: { ...base.login, status: "unknown" } },
            { ...base, login: { ...base.login, kind: "interactive" } },
            {
                ...base,
                login: { ...base.login, expiresAt: "2026-12-02T11:00:00.000Z" },
            },
            {
                ...base,
                login: { ...base.login, expiresAt: "2026-12-02T13:00:00.000Z" },
            },
            { ...base, gh: { installed: false, authenticated: false } },
            { ...base, git: { installed: false, version: null } },
        ];
        for (const health of table) {
            expect(blocksWork(health, now.getTime())).toBe(
                runnerHealthBlocksWork(health, now)
            );
        }
    });
});
