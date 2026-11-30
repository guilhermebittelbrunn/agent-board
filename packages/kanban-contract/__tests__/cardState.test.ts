import { describe, expect, it } from "vitest";
import { type BoardConfig, parseBoardConfig } from "../src/boardConfig";
import { resolveTransition } from "../src/cardState";

function buildConfig(): BoardConfig {
    const result = parseBoardConfig({
        version: 1,
        name: "next-boilerplate",
        stages: [
            {
                key: "analyze",
                column: "Análise",
                command: "/analyze",
                approval: "optional",
            },
            { key: "develop", column: "Executando", command: "/develop" },
            {
                key: "review",
                column: "Revisando",
                command: "/review",
                onRework: "develop",
            },
            {
                key: "test",
                column: "Testando",
                command: "/test",
                onRework: "develop",
            },
        ],
    });
    if (!result.success) {
        throw new Error("fixture must be valid");
    }
    return result.data;
}

const config = buildConfig();

describe("resolveTransition", () => {
    it("queues the next stage after a success", () => {
        const next = resolveTransition({
            config,
            current: {
                stageKey: "develop",
                state: "running",
                reworkLoops: 0,
                retries: 0,
            },
            outcome: "success",
            approvalGateEnabled: false,
        });

        expect(next).toEqual({
            stageKey: "review",
            state: "queued",
            reworkLoops: 0,
            retries: 0,
        });
    });

    it("waits for a human when the approval gate is on", () => {
        const next = resolveTransition({
            config,
            current: {
                stageKey: "analyze",
                state: "running",
                reworkLoops: 0,
                retries: 0,
            },
            outcome: "success",
            approvalGateEnabled: true,
        });

        expect(next.stageKey).toBe("develop");
        expect(next.state).toBe("idle");
    });

    it("sends the card back to develop on rework", () => {
        const next = resolveTransition({
            config,
            current: {
                stageKey: "test",
                state: "running",
                reworkLoops: 1,
                retries: 0,
            },
            outcome: "needs_rework",
            approvalGateEnabled: false,
        });

        expect(next).toEqual({
            stageKey: "develop",
            state: "queued",
            reworkLoops: 2,
            retries: 0,
        });
    });

    it("stops looping after the rework limit", () => {
        const next = resolveTransition({
            config,
            current: {
                stageKey: "review",
                state: "running",
                reworkLoops: 2,
                retries: 0,
            },
            outcome: "needs_rework",
            approvalGateEnabled: false,
        });

        expect(next).toEqual({
            stageKey: "review",
            state: "waiting_input",
            reworkLoops: 2,
            retries: 0,
        });
    });

    it("keeps the card in place when the agent asks a question", () => {
        const next = resolveTransition({
            config,
            current: {
                stageKey: "analyze",
                state: "running",
                reworkLoops: 0,
                retries: 0,
            },
            outcome: "needs_input",
            approvalGateEnabled: false,
        });

        expect(next.state).toBe("waiting_input");
        expect(next.stageKey).toBe("analyze");
    });

    it("finishes the pipeline after the last stage", () => {
        const next = resolveTransition({
            config,
            current: {
                stageKey: "test",
                state: "running",
                reworkLoops: 0,
                retries: 0,
            },
            outcome: "success",
            approvalGateEnabled: false,
        });

        expect(next.stageKey).toBeNull();
        expect(next.state).toBe("idle");
    });
});

describe("resolveTransition on the pull request stage", () => {
    const result = parseBoardConfig({
        version: 1,
        name: "board",
        stages: [
            { key: "test", column: "Testando", command: "/test" },
            {
                key: "pr",
                column: "Aguardando PR",
                command: "/observe",
                pullRequest: {},
            },
        ],
    });
    if (!result.success) {
        throw new Error("fixture must be valid");
    }
    const prConfig = result.data;

    it("keeps the card on the stage, idle, after a success", () => {
        const next = resolveTransition({
            config: prConfig,
            current: {
                stageKey: "pr",
                state: "running",
                reworkLoops: 1,
                retries: 0,
            },
            outcome: "success",
            approvalGateEnabled: false,
        });

        expect(next).toEqual({
            stageKey: "pr",
            state: "idle",
            reworkLoops: 1,
            retries: 0,
        });
    });

    it("still fails like any stage", () => {
        const next = resolveTransition({
            config: prConfig,
            current: {
                stageKey: "pr",
                state: "running",
                reworkLoops: 0,
                retries: 0,
            },
            outcome: "failed",
            approvalGateEnabled: false,
        });

        expect(next.state).toBe("failed");
    });
});

describe("resolveTransition inside a cycle", () => {
    const result = parseBoardConfig({
        version: 1,
        name: "board",
        stages: [
            {
                key: "analyze",
                column: "Análise",
                command: "/analyze",
                approval: "required",
            },
            {
                key: "test",
                column: "Testando",
                command: "/test",
                approval: "optional",
                onRework: "analyze",
            },
            {
                key: "pr",
                column: "Aguardando PR",
                command: "/observe",
                pullRequest: {},
            },
        ],
    });
    if (!result.success) {
        throw new Error("fixture must be valid");
    }
    const cycleConfig = result.data;

    it("skips required and optional approval", () => {
        for (const stageKey of ["analyze", "test"]) {
            const next = resolveTransition({
                config: cycleConfig,
                current: {
                    stageKey,
                    state: "running",
                    reworkLoops: 0,
                    retries: 0,
                },
                outcome: "success",
                approvalGateEnabled: true,
                cycle: { holdStageKey: null },
            });
            expect(next.state).toBe("queued");
        }
    });

    it("leaves the card idle on the hold stage", () => {
        const next = resolveTransition({
            config: cycleConfig,
            current: {
                stageKey: "test",
                state: "running",
                reworkLoops: 0,
                retries: 0,
            },
            outcome: "success",
            approvalGateEnabled: false,
            cycle: { holdStageKey: "test" },
        });
        expect(next).toEqual({
            stageKey: "test",
            state: "idle",
            reworkLoops: 0,
            retries: 0,
        });
    });

    it("waits for a person at the rework limit, as outside a cycle", () => {
        const next = resolveTransition({
            config: {
                ...cycleConfig,
                limits: { ...cycleConfig.limits, maxReworkLoops: 1 },
            },
            current: {
                stageKey: "test",
                state: "running",
                reworkLoops: 1,
                retries: 0,
            },
            outcome: "needs_rework",
            approvalGateEnabled: false,
            cycle: { holdStageKey: null },
        });
        expect(next.state).toBe("waiting_input");
    });
});

describe("resolveTransition retries", () => {
    const retryConfig = {
        ...config,
        limits: { ...config.limits, maxStageRetries: 1 },
    };
    const running = (retries: number) => ({
        stageKey: "develop",
        state: "running" as const,
        reworkLoops: 1,
        retries,
    });

    it("queues the same stage again after a retryable failure below the limit", () => {
        const next = resolveTransition({
            config: retryConfig,
            current: running(0),
            outcome: "failed",
            retryable: true,
            approvalGateEnabled: false,
        });
        expect(next).toEqual({
            stageKey: "develop",
            state: "queued",
            reworkLoops: 1,
            retries: 1,
        });
    });

    it("fails at the retry limit", () => {
        const next = resolveTransition({
            config: retryConfig,
            current: running(1),
            outcome: "failed",
            retryable: true,
            approvalGateEnabled: false,
        });
        expect(next.state).toBe("failed");
        expect(next.retries).toBe(1);
    });

    it("fails right away when retries are off", () => {
        const next = resolveTransition({
            config: {
                ...config,
                limits: { ...config.limits, maxStageRetries: 0 },
            },
            current: running(0),
            outcome: "failed",
            retryable: true,
            approvalGateEnabled: false,
        });
        expect(next.state).toBe("failed");
    });

    it("fails when the failure is not marked retryable", () => {
        const next = resolveTransition({
            config: retryConfig,
            current: running(0),
            outcome: "failed",
            approvalGateEnabled: false,
        });
        expect(next.state).toBe("failed");
    });

    it("resets the counter on success and on rework", () => {
        const success = resolveTransition({
            config: retryConfig,
            current: running(1),
            outcome: "success",
            approvalGateEnabled: false,
        });
        const rework = resolveTransition({
            config: retryConfig,
            current: { ...running(1), stageKey: "review" },
            outcome: "needs_rework",
            approvalGateEnabled: false,
        });
        expect(success.retries).toBe(0);
        expect(rework.retries).toBe(0);
    });

    it("keeps the counter while waiting for an answer", () => {
        const next = resolveTransition({
            config: retryConfig,
            current: running(1),
            outcome: "needs_input",
            approvalGateEnabled: false,
        });
        expect(next.retries).toBe(1);
    });
});
