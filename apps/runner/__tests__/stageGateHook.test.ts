import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { handleGateInput } from "../src/stage-gate-hook.ts";
import {
    GATE_CONFIG_FILE,
    type GateConfig,
    openStageGate,
} from "../src/stage-gate-server.ts";

const FAR = 3_600_000;
let dir = "";

beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), "stage-gate-hook-"));
});
afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
});

async function open(command: string) {
    const gate = await openStageGate({
        verify: { command, timeoutMinutes: 1 },
        deadlineAt: new Date(Date.now() + FAR),
        worktreeDir: dir,
        runDir: dir,
        env: process.env,
        report: () => Promise.resolve(),
        log: () => null,
    });
    const config = JSON.parse(
        await readFile(path.join(dir, GATE_CONFIG_FILE), "utf8")
    ) as GateConfig;
    return { gate, config };
}

const input = JSON.stringify({ tool_input: { outcome: "success" } });

describe("stage gate hook", () => {
    it("answers nothing when the command passes and a denial when it fails", async () => {
        const passing = await open("true");
        expect(await handleGateInput(input, passing.config)).toBe("");
        await passing.gate.shutdown();

        const failing = await open("false");
        const denial = JSON.parse(await handleGateInput(input, failing.config));
        expect(denial.hookSpecificOutput.permissionDecision).toBe("deny");
        await failing.gate.shutdown();
    });

    it("fails, so the session blocks the call, on a wrong token or a runner gone", async () => {
        const { gate, config } = await open("true");

        await expect(
            handleGateInput(input, { ...config, token: "nope" })
        ).rejects.toThrow("403");
        await gate.shutdown();
        await expect(handleGateInput(input, config)).rejects.toThrow();
    });
});
