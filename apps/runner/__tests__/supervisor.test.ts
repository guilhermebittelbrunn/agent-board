import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { createLiveInbox } from "../src/live-messages.ts";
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
const ANSWER_DELAY_MS = 150;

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
        prompt: "/analyze",
        inbox: createLiveInbox(),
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
        prompt: "/analyze",
        inbox: createLiveInbox(),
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
            prompt: "/analyze",
            inbox: createLiveInbox(),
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

    it("treats a run the board ended by timeout as a deadline, so the folder is kept", async () => {
        const { result } = await supervise(1, true, {
            heartbeat: () =>
                Promise.resolve({ active: false, endReason: "timeout" }),
        });
        expect(result.exit).toBe("deadline");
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
            prompt: "/analyze",
            inbox: createLiveInbox(),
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

/**
 * Stands in for the CLI's input: each line is echoed as a replay. `onLine` decides what follows
 * the prompt and each message.
 */
const inputScript = (body: string) => `
const emit = (r) => process.stdout.write(JSON.stringify(r) + "\\n");
let seen = 0;
let buffer = "";
emit({ type: "system", subtype: "init", session_id: "sess-1" });
process.stdin.on("data", (chunk) => {
    buffer += chunk;
    const lines = buffer.split("\\n");
    buffer = lines.pop();
    for (const line of lines) {
        const record = JSON.parse(line);
        seen += 1;
        ${body}
    }
});
`;

const RESULT = 'emit({ type: "result", subtype: "success" });';
const LIMIT = 'emit({ type: "result", subtype: "error_max_turns" });';
const REPLAY = "emit({ ...record, isReplay: true });";
const MESSAGE = {
    eventId: "e1",
    author: { login: "octo" },
    at: "2026-12-23T10:05:00.000Z",
    text: "Rode só o runner.",
};

async function superviseInput(
    body: string,
    overrides: Partial<SupervisorInput> = {}
) {
    const { result } = await supervise(0, false, {
        args: ["-e", inputScript(body)],
        heartbeat: () => Promise.resolve({ active: true, messages: [MESSAGE] }),
        ...overrides,
    });
    return result;
}

describe("superviseAgent with an open input", () => {
    it("writes the prompt first and closes the input at the result", async () => {
        const result = await superviseInput(`${REPLAY} ${RESULT}`, {
            heartbeat: () => Promise.resolve({ active: true }),
        });

        expect(result).toMatchObject({ exit: "exited", exitCode: 0 });
    });

    it("writes the offered message once and beats again when it is replayed", async () => {
        const inbox = createLiveInbox();
        const taken: string[] = [];
        let beatsAfterTaken = 0;

        const result = await superviseInput(
            `if (seen === 2) { ${REPLAY} setTimeout(() => { ${RESULT} }, 200); }`,
            {
                inbox,
                onDelivered: (message) => taken.push(message.eventId),
                heartbeat: () => {
                    beatsAfterTaken += taken.length;
                    return Promise.resolve({
                        active: true,
                        messages: [MESSAGE],
                    });
                },
            }
        );

        expect(result.exit).toBe("exited");
        expect(taken).toEqual(["e1"]);
        expect(beatsAfterTaken).toBeGreaterThan(0);
    });

    it("kills a session that hits the limit with a message still queued", async () => {
        const result = await superviseInput(
            `if (seen === 2) { ${LIMIT} setInterval(() => {}, 1000); }`
        );

        expect(result.exit).toBe("turn_limit");
        expect(result.exitCode).not.toBe(0);
    });

    it("lets a session at the limit with nothing queued exit on its own", async () => {
        const result = await superviseInput(LIMIT, {
            heartbeat: () => Promise.resolve({ active: true }),
        });

        expect(result).toMatchObject({ exit: "turn_limit", exitCode: 0 });
    });

    it("keeps the turn limit across the segments after a result", async () => {
        const turns = (from: number, to: number) =>
            `for (let i = ${from}; i <= ${to}; i++) emit({ type: "assistant", parent_tool_use_id: null, message: { id: "m" + i, content: [] } });`;

        const result = await superviseInput(
            `${turns(1, MAX_TURNS)} ${RESULT} ${turns(MAX_TURNS + 1, TURNS_PAST_LIMIT)} setInterval(() => {}, 1000);`,
            { heartbeat: () => Promise.resolve({ active: true }) }
        );

        expect(result.exit).toBe("turn_limit");
    });

    it("writes nothing when a beat answers with a message after the result", async () => {
        const inbox = createLiveInbox();

        const result = await superviseInput(
            `if (seen > 1) process.exit(7); ${RESULT} setTimeout(() => process.exit(0), 400);`,
            {
                inbox,
                heartbeat: () =>
                    new Promise((resolve) =>
                        setTimeout(
                            () =>
                                resolve({
                                    active: true,
                                    messages: [MESSAGE],
                                }),
                            ANSWER_DELAY_MS
                        )
                    ),
            }
        );

        expect(result).toMatchObject({ exit: "exited", exitCode: 0 });
        expect(inbox.hasQueued()).toBe(false);
        expect(inbox.delivered()).toEqual([]);
    });

    it("kills a session that hits the usage limit with a message still queued", async () => {
        const usageResult =
            'emit({ type: "result", subtype: "success", is_error: true, result: "Claude AI usage limit reached|" + (Math.floor(Date.now() / 1000) + 7200) });';

        const result = await superviseInput(
            `if (seen === 2) { ${usageResult} setInterval(() => {}, 1000); }`
        );

        expect(result.exit).toBe("usage_limited");
        expect(result.exitCode).not.toBe(0);
    });

    it("survives a session that closes its input while the runner writes", async () => {
        const MORE_THAN_A_PIPE_HOLDS = 1_000_000;
        const { result } = await supervise(0, false, {
            args: [
                "-e",
                'require("fs").closeSync(0); setTimeout(() => process.exit(0), 100);',
            ],
            prompt: "x".repeat(MORE_THAN_A_PIPE_HOLDS),
        });

        expect(result.exit).toBe("exited");
    });
});
