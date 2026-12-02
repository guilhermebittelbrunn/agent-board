import {
    FIRESTORE_QUOTA_EXCEEDED as BOARD_QUOTA_CODE,
    RUN_KINDS as BOARD_RUN_KINDS,
    USAGE_LIMIT_MAX_WAIT_MS as BOARD_USAGE_LIMIT_MAX_WAIT_MS,
    MAX_RUNNER_VERSION_LENGTH,
    RUNNER_HEARTBEAT_MS,
    RUNNER_IDLE_AFTER_MS,
    RUNNER_IDLE_POLL_MS,
    RUNNER_POLL_MS,
} from "@repo/kanban-contract";
import { describe, expect, it } from "vitest";
import { FIRESTORE_QUOTA_EXCEEDED, MAX_VERSION_LENGTH } from "../src/api.ts";
import { RUN_KINDS } from "../src/job.ts";
import { IDLE_AFTER_MS, IDLE_POLL_MS, POLL_MS } from "../src/poll.ts";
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
});
