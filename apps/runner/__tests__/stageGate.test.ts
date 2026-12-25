/** biome-ignore-all lint/style/noMagicNumbers: counts, limits and times are the fixtures of these cases. */
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import type { StageVerification } from "@repo/kanban-contract";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { verifyEnv } from "../src/session.ts";
import { createStageGate, type StageGateInput } from "../src/stage-gate.ts";

const FAR = 3_600_000;
let dir = "";

beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), "stage-gate-"));
});
afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
});

function gateFor(command: string, extra: Partial<StageGateInput> = {}) {
    const reports: StageVerification[] = [];
    const gate = createStageGate({
        verify: { command, timeoutMinutes: 1 },
        deadlineAt: new Date(Date.now() + FAR),
        worktreeDir: dir,
        env: process.env,
        report: (verification) => {
            reports.push(verification);
            return Promise.resolve();
        },
        log: () => null,
        killGraceMs: 100,
        ...extra,
    });
    return { gate, reports };
}

const runsOf = async () =>
    (await readFile(path.join(dir, "runs"), "utf8")).length;

const isAlive = (pid: number) => {
    try {
        process.kill(pid, 0);
        return true;
    } catch {
        return false;
    }
};

describe("createStageGate", () => {
    it("lets a passing command through and reports it without output", async () => {
        const { gate, reports } = gateFor("echo hello");

        expect(await gate.close("success")).toBeNull();
        expect(reports).toMatchObject([
            { status: "passed", exitCode: 0, failures: 0, output: "" },
        ]);
    });

    it("does not run for any other outcome", async () => {
        const { gate, reports } = gateFor("echo x >> runs");

        expect(await gate.close("needs_input")).toBeNull();
        expect(existsSync(path.join(dir, "runs"))).toBe(false);
        expect(reports).toEqual([]);
    });

    it("refuses the first failure with the output and lets the second through", async () => {
        const { gate, reports } = gateFor(
            "printf x >> runs; echo boom; exit 3"
        );

        const reason = await gate.close("success");

        expect(reason).toContain("falha 1 de 2, código de saída 3");
        expect(reason).toContain("<<<SAIDA\nboom\n\nSAIDA>>>");
        expect(await gate.close("success")).toBeNull();
        expect(await gate.close("success")).toBeNull();
        expect(await runsOf()).toBe(2);
        expect(reports.map((report) => report.failures)).toEqual([1, 2]);
    });

    it("masks, strips colors and cuts the output at its end", async () => {
        const { gate, reports } = gateFor(
            `printf '%09000d' 0; printf '\\033[31mred\\033[0m API_KEY=abcdefgh1234 %s/x' "$HOME"; exit 1`
        );

        await gate.close("success");

        const output = reports[0]?.output ?? "";
        expect(output).toHaveLength(8000);
        expect(output.endsWith("red API_KEY=*** ~/x")).toBe(true);
    });

    it("counts a command past its time as a failure and kills its children", async () => {
        const pids: number[] = [];
        const { gate, reports } = gateFor("sleep 30 & wait", {
            deadlineAt: new Date(Date.now() + 60_300),
            onSpawn: (pid) => pids.push(pid),
        });

        expect(await gate.close("success")).toContain("passou do tempo máximo");
        expect(reports).toMatchObject([
            { status: "timed_out", exitCode: null, failures: 1 },
        ]);
        await vi.waitFor(() => expect(isAlive(-(pids[0] ?? 0))).toBe(false));
    });

    it("does not leave behind what a passing command started", async () => {
        const { gate } = gateFor("sleep 30 & echo ok");

        expect(await gate.close("success")).toBeNull();
    });

    it("does not time out a command that already exited while its output is still open", async () => {
        const leaveChild =
            'require("node:child_process").spawn("sleep", ["5"], { detached: true, stdio: "inherit" }).unref()';
        const { gate, reports } = gateFor(
            `'${process.execPath}' -e '${leaveChild}'`,
            { deadlineAt: new Date(Date.now() + 63_000), killGraceMs: 3500 }
        );

        expect(await gate.close("success")).toBeNull();
        expect(reports).toMatchObject([{ status: "passed", exitCode: 0 }]);
    }, 10_000);

    it("refuses without running when the deadline leaves no time", async () => {
        const { gate, reports } = gateFor("printf x >> runs", {
            deadlineAt: new Date(Date.now() + 30_000),
        });

        expect(await gate.close("success")).toContain("faltam menos de 60");
        expect(existsSync(path.join(dir, "runs"))).toBe(false);
        expect(reports).toEqual([]);
    });

    it("does not count a failure the board never received", async () => {
        const report = vi.fn().mockRejectedValue(new Error("offline"));
        const { gate } = gateFor("exit 1", { report });

        for (let call = 0; call < 3; call += 1) {
            expect(await gate.close("success")).toContain(
                "o board não recebeu"
            );
        }
        expect(report).toHaveBeenCalledTimes(9);
    });

    it("runs once for calls that arrive together", async () => {
        const { gate } = gateFor("printf x >> runs; sleep 0.2; exit 1");

        const [first, second] = await Promise.all([
            gate.close("success"),
            gate.close("success"),
        ]);

        expect(first).toBe(second);
        expect(await runsOf()).toBe(1);
    });

    it("stops the command with the gate and reports nothing", async () => {
        const pids: number[] = [];
        const { gate, reports } = gateFor("sleep 30", {
            onSpawn: (pid) => pids.push(pid),
        });
        const closing = gate.close("success");

        await gate.shutdown();

        expect(await closing).toContain("a etapa foi encerrada");
        // A killed child stays in its group as a zombie until the system reaps it.
        await vi.waitFor(() => expect(isAlive(-(pids[0] ?? 0))).toBe(false));
        expect(reports).toEqual([]);
    });
});

describe("verifyEnv", () => {
    it("drops the board's and Claude's credentials", () => {
        expect(
            verifyEnv({
                PATH: "/bin",
                AGENT_BOARD_RUNNER_TOKEN: "a",
                OTHER: `kbl${"_"}x`,
                KANBAN_RUN_TOKEN: "b",
                CLAUDE_CODE_OAUTH_TOKEN: "c",
                ANTHROPIC_API_KEY: "d",
                ANTHROPIC_AUTH_TOKEN: "e",
            })
        ).toEqual({ PATH: "/bin" });
    });
});
