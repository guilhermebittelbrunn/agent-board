import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { type SupervisorInput, superviseAgent } from "../src/supervisor.ts";

const script = (turns: number, hang: boolean) => `
const emit = (r) => process.stdout.write(JSON.stringify(r) + "\\n");
emit({ type: "system", subtype: "init", session_id: "sess-1" });
for (let i = 1; i <= ${turns}; i++) {
    emit({ type: "assistant", parent_tool_use_id: null, message: { id: "m" + i, content: [] } });
}
${hang ? "setInterval(() => {}, 1000);" : 'emit({ type: "result", subtype: "success", total_cost_usd: 0.25 });'}
`;

const MINUTE_MS = 60_000;
const TURNS = 3;
const LINES_WITH_INIT_AND_RESULT = 5;
const MAX_TURNS = 5;
const TURNS_PAST_LIMIT = 9;
const SHORT_MS = 150;

const dirs: string[] = [];

afterAll(async () => {
    await Promise.all(
        dirs.map((dir) => rm(dir, { recursive: true, force: true }))
    );
});

async function tempDir() {
    const dir = await mkdtemp(path.join(os.tmpdir(), "runner-supervisor-"));
    dirs.push(dir);
    return dir;
}

async function supervise(
    turns: number,
    hang: boolean,
    overrides: Partial<SupervisorInput> = {}
) {
    const dir = await mkdtemp(path.join(os.tmpdir(), "runner-supervisor-"));
    dirs.push(dir);
    const logFile = path.join(dir, "run.jsonl");
    const result = await superviseAgent({
        command: process.execPath,
        args: ["-e", script(turns, hang)],
        cwd: dir,
        env: { PATH: process.env.PATH },
        maxTurns: MAX_TURNS,
        deadlineAt: new Date(Date.now() + MINUTE_MS),
        heartbeat: () => Promise.resolve({ active: true }),
        logFile,
        signal: new AbortController().signal,
        heartbeatIntervalMs: 50,
        killGraceMs: 500,
        ...overrides,
    });
    return { result, log: await readFile(logFile, "utf8") };
}

const limitScript = (withResult: boolean) => `
const reset = Math.floor(Date.now() / 1000) + 7200;
const emit = (r) => process.stdout.write(JSON.stringify(r) + "\\n");
emit({ type: "system", subtype: "init", session_id: "sess-1" });
emit({ type: "assistant", parent_tool_use_id: null, message: { id: "m1", content: [] } });
emit({ type: "assistant", parent_tool_use_id: null, error: "rate_limit", message: { id: "m2", model: "<synthetic>", content: [{ type: "text", text: "Claude AI usage limit reached|" + reset }] } });
${withResult ? 'emit({ type: "result", subtype: "success", is_error: true, result: "Claude AI usage limit reached|" + reset });' : ""}
process.exit(1);
`;

async function superviseLimit(withResult: boolean) {
    const dir = await mkdtemp(path.join(os.tmpdir(), "runner-supervisor-"));
    dirs.push(dir);
    return await superviseAgent({
        command: process.execPath,
        args: ["-e", limitScript(withResult)],
        cwd: dir,
        env: { PATH: process.env.PATH },
        maxTurns: MAX_TURNS,
        deadlineAt: new Date(Date.now() + MINUTE_MS),
        heartbeat: () => Promise.resolve({ active: true }),
        logFile: path.join(dir, "run.jsonl"),
        signal: new AbortController().signal,
        heartbeatIntervalMs: 50,
        killGraceMs: 500,
    });
}

describe("superviseAgent on a usage limit", () => {
    it("ends as usage limited when the result line says so", async () => {
        const result = await superviseLimit(true);

        expect(result.exit).toBe("usage_limited");
        expect(result.usageLimit).toEqual({
            resetAt: expect.any(String),
        });
    });

    it("ends as usage limited when only the CLI's message and a failing exit say so", async () => {
        const result = await superviseLimit(false);

        expect(result.exit).toBe("usage_limited");
        expect(result.exitCode).toBe(1);
    });

    it("reports no limit for a session that exits on its own", async () => {
        const { result } = await supervise(TURNS, false);

        expect(result.usageLimit).toBeNull();
    });
});

const assistantLine = (id: string, error?: string) =>
    `emit({ type: "assistant", parent_tool_use_id: null, ${error ? `error: "${error}", ` : ""}message: { id: "${id}", content: [] } });`;

async function superviseLines(lines: string[], exitCode = 1) {
    const emit = `const emit = (r) => process.stdout.write(JSON.stringify(r) + "\\n");`;
    const { result } = await supervise(0, false, {
        args: ["-e", [emit, ...lines, `process.exit(${exitCode});`].join("\n")],
    });
    return result;
}

const failedResult = (subtype: string) =>
    `emit({ type: "result", subtype: "${subtype}", is_error: true });`;

describe("superviseAgent on an error of the CLI", () => {
    it("names the error of the last message when the result only says it failed", async () => {
        const result = await superviseLines([
            assistantLine("m1", "server_error"),
            failedResult("success"),
        ]);

        expect(result.exit).toBe("exited");
        expect(result.cliError).toBe("server_error");
    });

    it("forgets an error the session recovered from", async () => {
        const result = await superviseLines([
            assistantLine("m1", "server_error"),
            assistantLine("m2"),
            failedResult("success"),
        ]);

        expect(result.cliError).toBe("unknown");
    });

    it("keeps the error of a session that died without a result", async () => {
        const died = await superviseLines([
            assistantLine("m1", "authentication_failed"),
        ]);
        const clean = await superviseLines(
            [assistantLine("m1", "authentication_failed")],
            0
        );

        expect(died.cliError).toBe("authentication_failed");
        expect(clean.cliError).toBeNull();
    });

    it("reports no error when the session ends on a limit", async () => {
        const turns = await superviseLines([failedResult("error_max_turns")]);
        const usage = await superviseLimit(true);

        expect(turns.exit).toBe("turn_limit");
        expect(turns.cliError).toBeNull();
        expect(usage.cliError).toBeNull();
    });

    it("blames no one when the runner stops a session that had already written an error", async () => {
        const beatAfterTheResultMs = 1500;
        const result = await superviseAgent({
            command: process.execPath,
            args: [
                "-e",
                `process.stdout.write(JSON.stringify({ type: "result", subtype: "error_during_execution", is_error: true }) + "\\n"); setInterval(() => {}, 1000);`,
            ],
            cwd: os.tmpdir(),
            env: { PATH: process.env.PATH },
            maxTurns: MAX_TURNS,
            deadlineAt: new Date(Date.now() + MINUTE_MS),
            heartbeat: () => Promise.resolve({ revoked: true }),
            logFile: path.join(await tempDir(), "run.jsonl"),
            signal: new AbortController().signal,
            heartbeatIntervalMs: beatAfterTheResultMs,
            killGraceMs: 500,
        });

        expect(result.exit).toBe("error");
        expect(result.cliError).toBeNull();
    });
});

describe("superviseAgent", () => {
    it("reports a session that exits on its own, with turns, session and cost", async () => {
        const { result, log } = await supervise(TURNS, false);
        expect(result).toMatchObject({
            exit: "exited",
            turns: TURNS,
            sessionId: "sess-1",
            exitCode: 0,
            costUsd: 0.25,
        });
        expect(log.split("\n").filter(Boolean)).toHaveLength(
            LINES_WITH_INIT_AND_RESULT
        );
    });

    it("stops the session one turn past the limit", async () => {
        const { result } = await supervise(TURNS_PAST_LIMIT, true);
        expect(result.exit).toBe("turn_limit");
        expect(result.turns).toBe(MAX_TURNS + 1);
    });

    it("stops when the heartbeat says the run was stopped on the board", async () => {
        const { result } = await supervise(1, true, {
            heartbeat: () => Promise.resolve({ active: false }),
        });
        expect(result.exit).toBe("stopped");
    });

    it("stops with an error when the runner was revoked", async () => {
        const { result } = await supervise(1, true, {
            heartbeat: () => Promise.resolve({ revoked: true }),
        });
        expect(result.exit).toBe("error");
    });

    it("reports Ctrl+C as interrupted", async () => {
        const controller = new AbortController();
        setTimeout(() => controller.abort(), SHORT_MS);
        const { result } = await supervise(1, true, {
            signal: controller.signal,
        });
        expect(result.exit).toBe("interrupted");
    });

    it("stops at the stage deadline", async () => {
        const { result } = await supervise(1, true, {
            deadlineAt: new Date(Date.now() + SHORT_MS),
        });
        expect(result.exit).toBe("deadline");
    });

    it("stops with an error, without throwing, when the session log cannot be written", async () => {
        const dir = await mkdtemp(path.join(os.tmpdir(), "runner-supervisor-"));
        dirs.push(dir);
        const result = await superviseAgent({
            command: process.execPath,
            args: ["-e", script(1, true)],
            cwd: dir,
            env: { PATH: process.env.PATH },
            maxTurns: MAX_TURNS,
            deadlineAt: new Date(Date.now() + MINUTE_MS),
            heartbeat: () => Promise.resolve({ active: true }),
            logFile: path.join(dir, "missing", "run.jsonl"),
            signal: new AbortController().signal,
            heartbeatIntervalMs: 50,
            killGraceMs: 500,
        });

        expect(result.exit).toBe("error");
        expect(result.logFailure).toBe("ENOENT");
    });

    it("reports no log failure when the log is written", async () => {
        const { result } = await supervise(TURNS, false);

        expect(result.logFailure).toBeNull();
    });
});
