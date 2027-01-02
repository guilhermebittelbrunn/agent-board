import {
    AGENT_CONFIG_PATHS as BOARD_AGENT_CONFIG_PATHS,
    RUN_SESSION_BATCH_MAX as BOARD_BATCH_MAX,
    RUN_SESSION_DENIAL_RULE_MAX as BOARD_DENIAL_RULE_MAX,
    RUN_SESSION_DENIAL_RULES_MAX as BOARD_DENIAL_RULES_MAX,
    RUN_SESSION_MAX_EVENTS as BOARD_MAX_EVENTS,
    FIRESTORE_QUOTA_EXCEEDED as BOARD_QUOTA_CODE,
    RUN_KINDS as BOARD_RUN_KINDS,
    SANDBOX_DOMAIN as BOARD_SANDBOX_DOMAIN,
    RUN_SESSION_TEXT_MAX as BOARD_TEXT_MAX,
    RUN_SESSION_TOOL_DETAIL_MAX as BOARD_TOOL_DETAIL_MAX,
    RUN_SESSION_TOOL_NAME_MAX as BOARD_TOOL_NAME_MAX,
    MAX_UNPUSHED_FILE_LENGTH as BOARD_UNPUSHED_FILE_LENGTH,
    MAX_UNPUSHED_FILES as BOARD_UNPUSHED_FILES,
    USAGE_LIMIT_MAX_WAIT_MS as BOARD_USAGE_LIMIT_MAX_WAIT_MS,
    MAX_VERIFY_COMMAND_LENGTH as BOARD_VERIFY_COMMAND_LENGTH,
    MAX_VERIFY_TIMEOUT_MINUTES as BOARD_VERIFY_TIMEOUT_MINUTES,
    MAX_RUNNER_VERSION_LENGTH,
    MAX_SANDBOX_DOMAINS,
    maskSessionSecrets,
    matchesPath,
    RUNNER_HEALTH_INTERVAL_MS,
    RUNNER_HEARTBEAT_MS,
    RUNNER_IDLE_AFTER_MS,
    RUNNER_IDLE_POLL_MS,
    RUNNER_MAX_SLOTS,
    RUNNER_POLL_MS,
    type RunnerHealth,
    runnerHealthBlocksWork,
    SANDBOX_BASE_DOMAINS,
    STAGE_VERIFICATION_MAX_FAILURES,
    STAGE_VERIFICATION_OUTPUT_MAX,
} from "@repo/kanban-contract";
import { describe, expect, it } from "vitest";
import { AGENT_CONFIG_PATHS, isAgentConfigPath } from "../src/agent-config.ts";
import { FIRESTORE_QUOTA_EXCEEDED, MAX_VERSION_LENGTH } from "../src/api.ts";
import {
    blocksWork,
    HEALTH_INTERVAL_MS,
    MAX_REPORTED_TEXT,
} from "../src/health.ts";
import {
    MAX_VERIFY_COMMAND_LENGTH,
    MAX_VERIFY_TIMEOUT_MINUTES,
    RUN_KINDS,
} from "../src/job.ts";
import { VERIFICATION_OUTPUT_MAX } from "../src/measure.ts";
import {
    IDLE_AFTER_MS,
    IDLE_POLL_MS,
    MAX_SLOTS,
    POLL_MS,
} from "../src/poll.ts";
import { MAX_JOB_SANDBOX_DOMAINS, SANDBOX_DOMAIN } from "../src/sandbox.ts";
import {
    maskSecrets,
    RUN_SESSION_BATCH_MAX,
    RUN_SESSION_DENIAL_RULE_MAX,
    RUN_SESSION_DENIAL_RULES_MAX,
    RUN_SESSION_MAX_EVENTS,
    RUN_SESSION_TEXT_MAX,
    RUN_SESSION_TOOL_DETAIL_MAX,
    RUN_SESSION_TOOL_NAME_MAX,
} from "../src/secret-mask.ts";
import { VERIFICATION_MAX_FAILURES } from "../src/stage-gate.ts";
import { DEFAULT_HEARTBEAT_MS } from "../src/supervisor.ts";
import {
    MAX_UNPUSHED_FILE_LENGTH,
    MAX_UNPUSHED_FILES,
} from "../src/unpushed-work.ts";
import { USAGE_LIMIT_MAX_WAIT_MS } from "../src/usage-limit.ts";

const KEYWORD_RUN = 1300;

describe("copies of the board contract", () => {
    it("cuts unpushed file names where the board does", () => {
        expect(MAX_UNPUSHED_FILES).toBe(BOARD_UNPUSHED_FILES);
        expect(MAX_UNPUSHED_FILE_LENGTH).toBe(BOARD_UNPUSHED_FILE_LENGTH);
    });

    it("restores the same agent config paths the board flags", () => {
        expect([...AGENT_CONFIG_PATHS]).toEqual([...BOARD_AGENT_CONFIG_PATHS]);
        for (const file of [
            ".claude",
            ".claude/hooks",
            ".claude/hooks/a.sh",
            ".Claude/Settings.json",
            ".claude/\u017fettings.json",
            ".mcp.json",
            "src/.mcp.json",
            ".claude/commands/x.md",
            "CLAUDE.md",
        ]) {
            expect(isAgentConfigPath(file)).toBe(
                matchesPath(BOARD_AGENT_CONFIG_PATHS, file)
            );
        }
    });

    it("polls and backs off on the intervals the board expects", () => {
        expect(POLL_MS).toBe(RUNNER_POLL_MS);
        expect(IDLE_POLL_MS).toBe(RUNNER_IDLE_POLL_MS);
        expect(IDLE_AFTER_MS).toBe(RUNNER_IDLE_AFTER_MS);
    });

    it("caps the slots at the number the board accepts", () => {
        expect(MAX_SLOTS).toBe(RUNNER_MAX_SLOTS);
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

    it("keeps the limits of the stage verification", () => {
        expect(MAX_VERIFY_COMMAND_LENGTH).toBe(BOARD_VERIFY_COMMAND_LENGTH);
        expect(MAX_VERIFY_TIMEOUT_MINUTES).toBe(BOARD_VERIFY_TIMEOUT_MINUTES);
        expect(VERIFICATION_OUTPUT_MAX).toBe(STAGE_VERIFICATION_OUTPUT_MAX);
        expect(VERIFICATION_MAX_FAILURES).toBe(STAGE_VERIFICATION_MAX_FAILURES);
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

const LONG_PAIRS = 25;

describe("copies of the session log contract", () => {
    it("keeps the same limits as the board", () => {
        expect(RUN_SESSION_BATCH_MAX).toBe(BOARD_BATCH_MAX);
        expect(RUN_SESSION_MAX_EVENTS).toBe(BOARD_MAX_EVENTS);
        expect(RUN_SESSION_TEXT_MAX).toBe(BOARD_TEXT_MAX);
        expect(RUN_SESSION_TOOL_DETAIL_MAX).toBe(BOARD_TOOL_DETAIL_MAX);
        expect(RUN_SESSION_TOOL_NAME_MAX).toBe(BOARD_TOOL_NAME_MAX);
        expect(RUN_SESSION_DENIAL_RULE_MAX).toBe(BOARD_DENIAL_RULE_MAX);
        expect(RUN_SESSION_DENIAL_RULES_MAX).toBe(BOARD_DENIAL_RULES_MAX);
    });

    it("masks the same text as the board", () => {
        const long = "A1".repeat(LONG_PAIRS);
        const inputs = [
            `kb${"l"}_${long}`,
            `kb${"r"}_run1_${long}`,
            `gh${"p"}_${long}`,
            `github${"_pat_"}${long}`,
            `sk${"-ant-"}${long}`,
            `AK${"IA"}ABCDEFGHIJ012345`,
            `AI${"za"}${long}`,
            `xo${"xb"}-1234567890-abcdef`,
            `ey${"J"}${long}.${long}.${long}`,
            `Authorization: Bearer ${long}`,
            "API_KEY=abcdefgh1234 e url?token=abcdefgh1234&x=1",
            "password: hunter2hunter2",
            `MY-APP_api-key_v2 = ${long}`,
            "token-".repeat(KEYWORD_RUN),
            `-----BEGIN PRIVATE KEY-----\n${long}`,
            "texto comum sem segredo, token: curto",
        ];
        for (const input of inputs) {
            expect(maskSecrets(input)).toBe(maskSessionSecrets(input));
        }
    });
});
