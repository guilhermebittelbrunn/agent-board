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

    it("refuses for the push before running the command, and verifies the outcome the push check left", async () => {
        const answer = (output: object) => () =>
            Promise.resolve(JSON.stringify({ hookSpecificOutput: output }));
        const deny = answer({ permissionDecision: "deny" });
        const warned = answer({
            permissionDecision: "allow",
            updatedInput: { outcome: "success", unpushedWork: {} },
        });
        const failed = answer({
            permissionDecision: "allow",
            updatedInput: { outcome: "failed" },
        });
        const { gate, config } = await open("echo x >> runs.txt; false");
        const runs = () =>
            readFile(path.join(dir, "runs.txt"), "utf8").catch(() => "");

        expect(await handleGateInput(input, config, deny)).toBe(await deny());
        expect(await handleGateInput(input, config, failed)).toBe(
            await failed()
        );
        expect(await runs()).toBe("");

        const refused = JSON.parse(
            await handleGateInput(input, config, warned)
        );
        expect(refused.hookSpecificOutput.permissionDecision).toBe("deny");
        expect(await runs()).toBe("x\n");
        await handleGateInput(input, config, warned);
        expect(await handleGateInput(input, config, warned)).toBe(
            await warned()
        );
        await gate.shutdown();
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
