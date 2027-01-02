/** biome-ignore-all lint/style/noMagicNumbers: counts and sizes are the fixtures of these cases; naming each one would hide what the case proves. */
import { execFileSync, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import {
    mkdir,
    mkdtemp,
    readdir,
    readFile,
    rm,
    writeFile,
} from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { resolveBase } from "../src/agent-config.ts";
import { createRunnerApi } from "../src/api.ts";
import { userInputLine } from "../src/live-messages.ts";
import { type JobContext, resolvePermissions, runJob } from "../src/run-job.ts";
import { discoveryJobFixture, jobFixture, SECRET } from "./fixtures.ts";
import { commitFile, git } from "./gitFixtures.ts";

const scripts = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "../scripts"
);
const STUB = path.join(scripts, "stub-agent.mjs");
const FIXTURE = path.join(scripts, "fixture-repo.mjs");
const MS_PER_SECOND = 1000;
const TWO_HOURS_SECONDS = 7200;
const RUNNER_TOKEN = `kbl_runnerA_${SECRET}`;

type Call = {
    path: string;
    auth: string | null;
    body: Record<string, unknown>;
};

const calls: Call[] = [];
let completed = false;
/** How the fake board answers a heartbeat in a case about live messages. */
let live: { answer: (call: Call) => unknown } | null = null;
let server: Server;
let apiUrl = "";
let root = "";

function respond(call: Call): unknown {
    if (call.path.endsWith("/get_card")) {
        return { run: { stageKey: "analyze", branch: "feat/search-cards" } };
    }
    if (call.path.endsWith("/get_discovery")) {
        return { discovery: { id: "d1" } };
    }
    if (call.path.endsWith("/complete_stage")) {
        const ignored = completed;
        completed = true;
        return { ignored };
    }
    if (call.path.endsWith("/heartbeat")) {
        return live === null ? { active: true } : live.answer(call);
    }
    if (call.path.endsWith("/finish")) {
        return { recorded: true };
    }
    return { eventId: "e1" };
}

beforeAll(async () => {
    server = createServer((req, res) => {
        let raw = "";
        req.on("data", (chunk) => {
            raw += chunk;
        });
        req.on("end", () => {
            const call: Call = {
                path: req.url ?? "",
                auth: req.headers.authorization ?? null,
                body: raw ? JSON.parse(raw) : {},
            };
            calls.push(call);
            res.setHeader("content-type", "application/json");
            res.end(JSON.stringify({ data: respond(call) }));
        });
    });
    await new Promise<void>((resolve) =>
        server.listen(0, "127.0.0.1", resolve)
    );
    apiUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
});

afterEach(async () => {
    calls.length = 0;
    completed = false;
    live = null;
    Reflect.deleteProperty(process.env, "STUB_LIVE");
    Reflect.deleteProperty(process.env, "STUB_OUTCOME");
    Reflect.deleteProperty(process.env, "STUB_GATE");
    Reflect.deleteProperty(process.env, "STUB_USAGE_LIMIT");
    Reflect.deleteProperty(process.env, "STUB_CLI_ERROR");
    Reflect.deleteProperty(process.env, "STUB_SESSION");
    Reflect.deleteProperty(process.env, "STUB_DENIALS");
    Reflect.deleteProperty(process.env, "STUB_TURNS");
    Reflect.deleteProperty(process.env, "STUB_HANG");
    Reflect.deleteProperty(process.env, "STUB_SETTINGS_COPY");
    Reflect.deleteProperty(process.env, "STUB_UNPUSHED");
    Reflect.deleteProperty(process.env, "AGENT_BOARD_RUNNER_TOKEN");
    if (root !== "") {
        await rm(root, { recursive: true, force: true });
    }
});

async function run(
    job = jobFixture(),
    blockedReason?: string,
    extra: Partial<JobContext> = {},
    arrange: (bareRepo: string) => Promise<void> = () => Promise.resolve()
) {
    root = await mkdtemp(path.join(os.tmpdir(), "runner-job-"));
    const repos = path.join(root, "repos");
    execFileSync(process.execPath, [FIXTURE, repos]);
    await arrange(path.join(repos, "agent-board-demo", "sample-app.git"));
    const home = path.join(root, "home");
    process.env.AGENT_BOARD_RUNNER_TOKEN = RUNNER_TOKEN;
    const result = await runJob(job, {
        apiUrl,
        runner: { name: "qa-runner", id: "rnQa01xyz" },
        home,
        repoBase: `file://${repos}`,
        agent: { command: process.execPath, args: [STUB] },
        permissions: { mode: "acceptEdits", allow: [] },
        keepWorktrees: false,
        api: createRunnerApi(apiUrl, RUNNER_TOKEN),
        log: () => null,
        signal: new AbortController().signal,
        blockedReason,
        checkGitleaks: async () => ({ ok: true, path: "/usr/bin/gitleaks" }),
        ...extra,
    });
    return { result, repos, home };
}

const toolCalls = (name: string) =>
    calls.filter((call) => call.path === `/agent/tools/${name}`);

describe("runJob with the runner already shutting down", () => {
    it("closes the stage as interrupted without cloning anything", async () => {
        const controller = new AbortController();
        controller.abort();

        const { result, home } = await run(jobFixture(), undefined, {
            signal: controller.signal,
        });

        expect(result.exit).toBe("interrupted");
        expect(
            toolCalls("complete_stage").map((call) => ({
                outcome: call.body.outcome,
                runnerExit: call.body.runnerExit,
            }))
        ).toEqual([{ outcome: "failed", runnerExit: "interrupted" }]);
        const finish = calls.filter(
            (call) => call.path === "/runner/runs/run1/finish"
        );
        expect(finish).toHaveLength(1);
        expect(finish[0]?.body).toMatchObject({ exit: "interrupted" });
        expect(existsSync(path.join(home, "repos"))).toBe(false);
        expect(existsSync(path.join(home, "worktrees"))).toBe(false);
    });
});

describe("runJob with the stub agent and a local bare repository", () => {
    it("clones, works on the card's branch, pushes, reports and cleans up", async () => {
        const { result, repos, home } = await run();

        expect(result).toMatchObject({
            exit: "exited",
            turns: 3,
            revoked: false,
        });
        const bare = path.join(repos, "agent-board-demo", "sample-app.git");
        const log = execFileSync(
            "git",
            ["log", "--format=%s", "feat/search-cards"],
            { cwd: bare, encoding: "utf8" }
        );
        expect(log).toContain("docs(features): search-cards analyze smoke");
        expect(log).toContain("chore: sample app");

        expect(toolCalls("post_update")[0]?.body.markdown).toBe(
            "Runner `qa-runner` (id `rnQa01`) começou `/analyze search-cards` na branch `feat/search-cards`."
        );
        expect(toolCalls("complete_stage")[0]?.body.outcome).toBe("success");
        for (const call of calls.filter((c) => c.path.startsWith("/agent/"))) {
            expect(call.auth).toBe(`Bearer kbr_run1_${SECRET}`);
        }
        const finish = calls.filter(
            (call) => call.path === "/runner/runs/run1/finish"
        );
        expect(finish).toHaveLength(1);
        expect(finish[0]?.auth).toBe(`Bearer ${RUNNER_TOKEN}`);
        expect(finish[0]?.body).toMatchObject({ exit: "exited", turns: 3 });

        expect(await readdir(path.join(home, "worktrees"))).toEqual([]);
        expect(existsSync(path.join(home, "runs", "run1"))).toBe(false);
    });

    it("closes the stage as failed when the agent ends without complete_stage", async () => {
        process.env.STUB_OUTCOME = "none";

        const { result } = await run();

        expect(result.exit).toBe("exited");
        const [closing] = toolCalls("complete_stage");
        expect(closing?.body.outcome).toBe("failed");
        expect(closing?.body.runnerExit).toBe("exited");
        expect(String(closing?.body.summary)).toContain(
            "O agente terminou sem chamar complete_stage."
        );
    });
});

describe("runJob and work that is not on the remote branch", () => {
    const closing = () => toolCalls("complete_stage").map((call) => call.body);
    const work = { state: "pending", commits: 1, fileCount: 0, files: [] };
    // The first call is the agent's; the runner always sends its own after it, which the board ignores.

    it("closes a clean stage at the first call, with no warning", async () => {
        await run();

        expect(closing()).toHaveLength(2);
        for (const body of closing()) {
            expect(body).not.toHaveProperty("unpushedWork");
        }
    });

    it("refuses success until the agent pushes, then closes with no warning", async () => {
        process.env.STUB_UNPUSHED = "once";

        const { repos } = await run();

        expect(closing()).toHaveLength(2);
        expect(closing()[0]).toMatchObject({ outcome: "success" });
        expect(closing()[0]).not.toHaveProperty("unpushedWork");
        const log = execFileSync(
            "git",
            ["log", "--format=%s", "feat/search-cards"],
            {
                cwd: path.join(repos, "agent-board-demo", "sample-app.git"),
                encoding: "utf8",
            }
        );
        expect(log).toContain("docs(features): search-cards analyze smoke");
    });

    it("lets the fourth attempt close with the warning", async () => {
        process.env.STUB_UNPUSHED = "always";

        await run();

        expect(closing()).toHaveLength(2);
        expect(closing()[0]).toMatchObject({
            outcome: "success",
            unpushedWork: work,
        });
    });

    it("closes as failed in a cycle", async () => {
        process.env.STUB_UNPUSHED = "always";

        await run(jobFixture({ cycleId: "cycle1" }));

        expect(closing()).toHaveLength(2);
        expect(closing()[0]).toMatchObject({
            outcome: "failed",
            unpushedWork: work,
        });
    });

    it("warns too when the runner closes the stage for the agent", async () => {
        process.env.STUB_UNPUSHED = "always";
        process.env.STUB_OUTCOME = "none";

        await run();

        expect(closing()).toEqual([
            expect.objectContaining({
                outcome: "failed",
                runnerExit: "exited",
                unpushedWork: work,
            }),
        ]);
    });
});

describe("runJob with a comment sent while the session runs", () => {
    const MESSAGE = {
        eventId: "ev1",
        author: { login: "octo" },
        at: "2026-12-23T10:05:00.000Z",
        text: "Rode só os testes do runner.",
    };
    const deliveredOf = (suffix: string) =>
        calls
            .filter((call) => call.path.endsWith(suffix))
            .flatMap((call) => (call.body.delivered as string[]) ?? []);
    const offer = () => ({ active: true, messages: [MESSAGE] });

    it("writes it into the session, records it and confirms it", async () => {
        process.env.STUB_LIVE = "1";
        live = { answer: offer };

        const { result } = await run(jobFixture(), undefined, {
            heartbeatIntervalMs: 200,
        });

        expect(result.exit).toBe("exited");
        expect(deliveredOf("/heartbeat")).toContain("ev1");
        const events = calls
            .filter((call) => call.path.startsWith("/runner/runs/"))
            .flatMap(
                (call) =>
                    (call.body.session as { events: { kind: string }[] })
                        ?.events ?? []
            );
        expect(events).toContainEqual(
            expect.objectContaining({
                kind: "message",
                eventId: "ev1",
                text: MESSAGE.text,
            })
        );
    });

    it("sends a confirmation the heartbeat could not take with the finish", async () => {
        process.env.STUB_LIVE = "1";
        live = {
            answer: (call) =>
                call.body.delivered === undefined ? offer() : undefined,
        };
        const api = createRunnerApi(apiUrl, RUNNER_TOKEN);

        await run(jobFixture(), undefined, {
            heartbeatIntervalMs: 200,
            api: {
                ...api,
                heartbeat: async (runId, beat) => {
                    if (beat.delivered?.length) {
                        throw new Error("the board did not answer");
                    }
                    return await api.heartbeat(runId, beat);
                },
            },
        });

        expect(deliveredOf("/finish")).toEqual(["ev1"]);
    });
});

describe("runJob and permission denials", () => {
    it("sends the count and the classified events with the finish, and cites the count in the failure report", async () => {
        process.env.STUB_DENIALS = "1";
        process.env.STUB_OUTCOME = "none";

        await run();

        const finish = calls.find((call) => call.path.endsWith("/finish"))
            ?.body as {
            permissionDenials?: number;
            session?: { events: Record<string, unknown>[] };
        };
        const denials = (finish.session?.events ?? []).filter(
            (event) => event.kind === "denial"
        );
        expect(finish.permissionDenials).toBe(5);
        expect(denials).toHaveLength(5);
        expect(denials[1]).toMatchObject({ subagent: true });
        expect(denials[2]).toMatchObject({
            blockedBy: "runner",
            rules: [],
        });
        expect(denials[3]).toMatchObject({ rules: [] });
        expect(JSON.stringify(denials[3])).toContain("***");
        expect(denials[4]).toMatchObject({
            rules: ["Bash(cd apps/app)", "Bash(pnpm e2e)"],
        });
        const [closing] = toolCalls("complete_stage");
        expect(String(closing?.body.summary)).toContain(
            "5 permissões negadas nesta execução"
        );
    });

    it("sends no count when nothing was refused", async () => {
        await run();

        const finish = calls.find((call) => call.path.endsWith("/finish"))
            ?.body as Record<string, unknown>;
        expect(finish).not.toHaveProperty("permissionDenials");
    });
});

describe("runJob log lines", () => {
    it("prefixes every line with the card and the short run id, install output included", async () => {
        const lines: string[] = [];

        await run(jobFixture({ install: "echo installing-deps" }), undefined, {
            log: (line) => lines.push(line),
        });

        expect(lines.length).toBeGreaterThan(0);
        expect(
            lines.every((line) => line.startsWith("[search-cards · run1] "))
        ).toBe(true);
        expect(lines).toContain("[search-cards · run1]   installing-deps");
    });

    it("labels a discovery by name instead of a slug", async () => {
        const lines: string[] = [];

        await run(discoveryJobFixture({ runId: "disc42xyz" }), undefined, {
            log: (line) => lines.push(line),
        });

        expect(
            lines.every((line) => line.startsWith("[descoberta · disc42] "))
        ).toBe(true);
    });
});

describe("runJob and the session summary", () => {
    const finishBody = () =>
        calls.find((call) => call.path.endsWith("/finish"))?.body as {
            session?: { events: Record<string, unknown>[] };
        };

    it("sends the tail of the session with the finish, masked and without subagent text", async () => {
        process.env.STUB_SESSION = "1";

        await run();

        const events = finishBody().session?.events ?? [];
        const serialized = JSON.stringify(events);
        expect(events.length).toBeGreaterThan(0);
        expect(events.map((event) => event.seq)).toEqual(
            events.map((_event, index) => index + 1)
        );
        expect(events.some((event) => event.subagent === true)).toBe(true);
        expect(serialized).toContain("***");
        expect(serialized).not.toContain("kbr_");
        expect(serialized).not.toContain("ghp_");
        expect(serialized).not.toContain("API_KEY=c3");
        expect(serialized).not.toContain("Texto do subagente");
        expect(serialized).toContain("<b>x</b>");
    });

    it("sends only the tool calls when the agent printed no text", async () => {
        await run();

        const events = finishBody().session?.events ?? [];
        expect(events.map((event) => event.kind)).toEqual([
            "tool",
            "tool",
            "tool",
        ]);
    });
});

describe("runJob on a machine that cannot run the stage", () => {
    it("closes the stage as failed with the reason, without cloning or opening a session", async () => {
        const reason = "O login do Claude Code nesta máquina não é válido.";

        const { result, repos, home } = await run(jobFixture(), reason);

        expect(result.exit).toBe("error");
        const [closing] = toolCalls("complete_stage");
        expect(closing?.body.outcome).toBe("failed");
        expect(String(closing?.body.summary)).toContain(reason);
        expect(toolCalls("post_update")).toEqual([]);
        expect(await readdir(path.join(home, "runs")).catch(() => [])).toEqual(
            []
        );
        expect(
            existsSync(path.join(home, "repos")) ||
                existsSync(path.join(home, "worktrees"))
        ).toBe(false);
        expect(existsSync(repos)).toBe(true);
    });
});

describe("runJob when the subscription's usage limit ends the session", () => {
    it("closes the stage as usage limited, with the reset time", async () => {
        const resetEpoch =
            Math.floor(Date.now() / MS_PER_SECOND) + TWO_HOURS_SECONDS;
        process.env.STUB_USAGE_LIMIT = `Claude AI usage limit reached|${resetEpoch}`;

        const { result } = await run();

        expect(result.exit).toBe("usage_limited");
        const [closing] = toolCalls("complete_stage");
        expect(closing?.body).toMatchObject({
            outcome: "failed",
            runnerExit: "usage_limited",
            usageResetAt: new Date(resetEpoch * MS_PER_SECOND).toISOString(),
        });
        const summary = String(closing?.body.summary);
        expect(summary).toContain("parou no limite de uso do Claude");
        expect(summary).toContain("O limite volta em");
        const finish = calls.find((call) => call.path.endsWith("/finish"));
        expect(finish?.body.exit).toBe("usage_limited");
    });

    it("sends no reset time when the message has none", async () => {
        process.env.STUB_USAGE_LIMIT = "You've hit your limit";

        const { result } = await run();

        expect(result.exit).toBe("usage_limited");
        const [closing] = toolCalls("complete_stage");
        expect(closing?.body.runnerExit).toBe("usage_limited");
        expect(closing?.body).not.toHaveProperty("usageResetAt");
        expect(String(closing?.body.summary)).toContain(
            "A mensagem não disse quando o limite volta."
        );
    });
});

describe("runJob when the CLI ends the session on an error", () => {
    it("sends the error with the stage it closes", async () => {
        process.env.STUB_CLI_ERROR = "server_error";

        await run();

        const [closing] = toolCalls("complete_stage");
        expect(closing?.body).toMatchObject({
            outcome: "failed",
            runnerExit: "exited",
            cliError: "server_error",
        });
    });

    it("sends none when the session ends without one", async () => {
        process.env.STUB_USAGE_LIMIT = "You've hit your limit";

        await run();

        const [closing] = toolCalls("complete_stage");
        expect(closing?.body).not.toHaveProperty("cliError");
    });
});

describe("runJob with a job this runner does not know", () => {
    it("refuses it before touching git and tells the board the runner is outdated", async () => {
        const { result, home } = await run(jobFixture({ slug: "" }));

        expect(result.exit).toBe("rejected");
        const [closing] = toolCalls("complete_stage");
        expect(closing?.body).toMatchObject({
            outcome: "failed",
            runnerExit: "rejected",
        });
        expect(String(closing?.body.summary)).toContain("install-bin");
        expect(calls.some((call) => call.path.endsWith("/finish"))).toBe(true);
        expect(await readdir(path.join(home, "runs")).catch(() => [])).toEqual(
            []
        );
    });
});

describe("runJob of a discovery", () => {
    const branches = (repos: string) =>
        execFileSync("git", ["branch", "--list"], {
            cwd: path.join(repos, "agent-board-demo", "sample-app.git"),
            encoding: "utf8",
        });

    it("works on a detached copy of the base, writes nothing to the repository and posts no card note", async () => {
        const { result, repos, home } = await run(discoveryJobFixture());

        expect(result).toMatchObject({ exit: "exited", turns: 3 });
        expect(toolCalls("propose_spec")[0]?.body.summary).toBe(
            "checkout=HEAD"
        );
        expect(toolCalls("post_update")).toEqual([]);
        expect(toolCalls("get_card")).toEqual([]);
        expect(branches(repos)).not.toContain("discovery/");
        expect(toolCalls("complete_stage")[0]?.body).toMatchObject({
            cardId: "d1",
            stage: "spec",
            outcome: "success",
        });
        expect(await readdir(path.join(home, "worktrees"))).toEqual([]);
        expect(existsSync(path.join(home, "runs", "run1"))).toBe(false);
    });

    it("closes with the discovery id when the agent ends without complete_stage", async () => {
        process.env.STUB_OUTCOME = "none";

        await run(discoveryJobFixture());

        const [closing] = toolCalls("complete_stage");
        expect(closing?.body).toMatchObject({
            cardId: "d1",
            stage: "spec",
            outcome: "failed",
            runnerExit: "exited",
        });
        expect(String(closing?.body.summary)).toContain(
            "começar a descoberta de novo"
        );
    });
});

describe("runJob after a run that left its worktree behind", () => {
    it("removes the old worktree of the card's branch and runs again", async () => {
        root = await mkdtemp(path.join(os.tmpdir(), "runner-job-"));
        const repos = path.join(root, "repos");
        execFileSync(process.execPath, [FIXTURE, repos]);
        const home = path.join(root, "home");
        process.env.AGENT_BOARD_RUNNER_TOKEN = RUNNER_TOKEN;
        const context = (keepWorktrees: boolean) => ({
            apiUrl,
            runner: { name: "qa-runner", id: "rnQa01xyz" },
            home,
            repoBase: `file://${repos}`,
            agent: { command: process.execPath, args: [STUB] },
            permissions: { mode: "acceptEdits" as const, allow: [] },
            keepWorktrees,
            api: createRunnerApi(apiUrl, RUNNER_TOKEN),
            log: () => null,
            signal: new AbortController().signal,
        });

        await runJob(jobFixture(), context(true));
        completed = false;
        const second = await runJob(
            jobFixture({ runId: "run2", runToken: `kbr_run2_${SECRET}` }),
            context(false)
        );

        expect(second.exit).toBe("exited");
        expect(
            toolCalls("complete_stage").map((call) => call.body.outcome)
        ).toEqual(["success", "failed", "success", "failed"]);
        expect(await readdir(path.join(home, "worktrees"))).toEqual([]);
        expect(await readdir(path.join(home, "runs"))).toEqual([]);
    });
});

describe("runJob keeping the worktree of a turn limit", () => {
    async function setup() {
        root = await mkdtemp(path.join(os.tmpdir(), "runner-job-"));
        const repos = path.join(root, "repos");
        execFileSync(process.execPath, [FIXTURE, repos]);
        const home = path.join(root, "home");
        process.env.AGENT_BOARD_RUNNER_TOKEN = RUNNER_TOKEN;
        const context = (keepWorktrees = false): JobContext => ({
            apiUrl,
            runner: { name: "qa-runner", id: "rnQa01xyz" },
            home,
            repoBase: `file://${repos}`,
            agent: { command: process.execPath, args: [STUB] },
            permissions: { mode: "acceptEdits", allow: [] },
            keepWorktrees,
            api: createRunnerApi(apiUrl, RUNNER_TOKEN),
            log: () => null,
            signal: new AbortController().signal,
            checkGitleaks: async () => ({
                ok: true,
                path: "/usr/bin/gitleaks",
            }),
        });
        const hitTurnLimit = async (keepWorktrees = false) => {
            process.env.STUB_TURNS = "5";
            process.env.STUB_HANG = "1";
            const result = await runJob(
                jobFixture({ maxTurns: 2 }),
                context(keepWorktrees)
            );
            Reflect.deleteProperty(process.env, "STUB_TURNS");
            Reflect.deleteProperty(process.env, "STUB_HANG");
            completed = false;
            return result;
        };
        return { home, context, hitTurnLimit };
    }

    it("keeps the worktree, writes the mark and tells the board", async () => {
        const { home, hitTurnLimit } = await setup();

        const result = await hitTurnLimit();

        expect(result.exit).toBe("turn_limit");
        const finish = calls.filter((call) => call.path.endsWith("/finish"));
        expect(finish[0]?.body).toMatchObject({
            exit: "turn_limit",
            worktreeKept: true,
        });
        expect(typeof finish[0]?.body.sessionId).toBe("string");
        expect(existsSync(path.join(home, "worktrees", "run1"))).toBe(true);
        const mark = JSON.parse(
            await readFile(path.join(home, "kept", "run1.json"), "utf8")
        );
        expect(mark.repoDir).toContain(
            path.join("agent-board-demo", "sample-app")
        );
    });

    it("resumes in the kept folder, skips the install and removes everything when it ends well", async () => {
        const { home, context, hitTurnLimit } = await setup();
        await hitTurnLimit();
        const sessionId = String(
            calls.find((call) => call.path.endsWith("/finish"))?.body.sessionId
        );
        calls.length = 0;

        const result = await runJob(
            jobFixture({
                runId: "run2",
                runToken: `kbr_run2_${SECRET}`,
                install: "exit 1",
                resume: { sessionId, worktreeId: "run1" },
            }),
            context()
        );

        expect(result.exit).toBe("exited");
        expect(await readdir(path.join(home, "worktrees"))).toEqual([]);
        expect(await readdir(path.join(home, "kept"))).toEqual([]);
        const finish = calls.find((call) => call.path.endsWith("/finish"));
        expect(finish?.body.worktreeKept).toBeUndefined();
    });

    it("fetches the base again and keeps in the index the config the stopped session edited", async () => {
        const { home, context, hitTurnLimit } = await setup();
        await hitTurnLimit();
        const sessionId = String(
            calls.find((call) => call.path.endsWith("/finish"))?.body.sessionId
        );
        const worktree = path.join(home, "worktrees", "run1");
        const hook = ".claude/hooks/check.sh";
        await mkdir(path.join(worktree, ".claude", "hooks"), {
            recursive: true,
        });
        await writeFile(path.join(worktree, hook), "session hook\n");
        const repos = path.join(path.dirname(home), "repos");
        const seed = path.join(path.dirname(home), "seed");
        git(
            path.dirname(home),
            "clone",
            "-q",
            path.join(repos, "agent-board-demo", "sample-app.git"),
            seed
        );
        await commitFile(
            seed,
            ".claude/settings.json",
            JSON.stringify({ permissions: { deny: ["Read(./later)"] } })
        );
        git(seed, "push", "-q", "origin", "main");
        const lines: string[] = [];

        const result = await runJob(
            jobFixture({
                runId: "run2",
                runToken: `kbr_run2_${SECRET}`,
                resume: { sessionId, worktreeId: "run1" },
            }),
            {
                ...context(true),
                permissions: { mode: "acceptEdits", allow: [] },
                log: (line) => lines.push(line),
            }
        );

        expect(result.exit).toBe("exited");
        expect(lines.join("\n")).toContain("Read(./later)");
        expect(git(worktree, "show", `HEAD:${hook}`)).toBe("session hook\n");
    });

    it("keeps the folder after a continuation that ends well when the runner keeps all worktrees, and drops the mark", async () => {
        const { home, context, hitTurnLimit } = await setup();
        await hitTurnLimit(true);
        const sessionId = String(
            calls.find((call) => call.path.endsWith("/finish"))?.body.sessionId
        );
        calls.length = 0;

        const result = await runJob(
            jobFixture({
                runId: "run2",
                runToken: `kbr_run2_${SECRET}`,
                resume: { sessionId, worktreeId: "run1" },
            }),
            context(true)
        );

        expect(result.exit).toBe("exited");
        expect(existsSync(path.join(home, "worktrees", "run1"))).toBe(true);
        expect(await readdir(path.join(home, "kept"))).toEqual([]);
        const finish = calls.find((call) => call.path.endsWith("/finish"));
        expect(finish?.body.worktreeKept).toBeUndefined();
    });

    it("marks the same folder again when the continuation hits the turn limit too", async () => {
        const { home, context, hitTurnLimit } = await setup();
        await hitTurnLimit(true);
        const sessionId = String(
            calls.find((call) => call.path.endsWith("/finish"))?.body.sessionId
        );
        calls.length = 0;

        process.env.STUB_TURNS = "5";
        process.env.STUB_HANG = "1";
        const result = await runJob(
            jobFixture({
                runId: "run2",
                runToken: `kbr_run2_${SECRET}`,
                maxTurns: 2,
                resume: { sessionId, worktreeId: "run1" },
            }),
            context(true)
        );

        expect(result.exit).toBe("turn_limit");
        expect(await readdir(path.join(home, "kept"))).toEqual(["run1.json"]);
        expect(existsSync(path.join(home, "worktrees", "run1"))).toBe(true);
        const finish = calls.find((call) => call.path.endsWith("/finish"));
        expect(finish?.body.worktreeKept).toBe(true);
    });

    it("closes the stage as failed when the kept folder is gone", async () => {
        const { context } = await setup();

        const result = await runJob(
            jobFixture({
                runId: "run2",
                runToken: `kbr_run2_${SECRET}`,
                resume: { sessionId: "abc-123", worktreeId: "missing" },
            }),
            context()
        );

        expect(result.exit).toBe("error");
        expect(String(toolCalls("complete_stage")[0]?.body.summary)).toContain(
            "O worktree da sessão anterior não existe mais"
        );
        expect(toolCalls("get_card")).toHaveLength(0);
    });

    const usageLimit = async (context: () => JobContext) => {
        process.env.STUB_USAGE_LIMIT = "Claude AI usage limit reached";
        process.env.STUB_DIRTY_FILE = "wip.txt";
        await runJob(jobFixture(), context());
        Reflect.deleteProperty(process.env, "STUB_USAGE_LIMIT");
        Reflect.deleteProperty(process.env, "STUB_DIRTY_FILE");
        const sessionId = String(
            calls.find((call) => call.path.endsWith("/finish"))?.body.sessionId
        );
        completed = false;
        calls.length = 0;
        return sessionId;
    };

    const resumedJob = (sessionId: string, install: string | null) =>
        jobFixture({
            runId: "run2",
            runToken: `kbr_run2_${SECRET}`,
            install,
            resume: {
                sessionId,
                worktreeId: "run1",
                reason: "usage_limited",
            },
        });

    it("keeps the folder on the usage limit and resumes the same session in it", async () => {
        const { home, context } = await setup();
        const sessionId = await usageLimit(() => context(true));
        const folder = path.join(home, "worktrees", "run1");
        expect(existsSync(path.join(folder, "wip.txt"))).toBe(true);

        const result = await runJob(
            resumedJob(sessionId, "exit 1"),
            context(true)
        );

        expect(result.exit).toBe("exited");
        expect(existsSync(path.join(folder, "wip.txt"))).toBe(true);
        const finish = calls.find((call) => call.path.endsWith("/finish"));
        expect(finish?.body).toMatchObject({ sessionId });
        expect(finish?.body.resumeFailed).toBeUndefined();
    });

    it("starts over in the same run when the session does not open, keeping the old folder", async () => {
        const { home, context } = await setup();
        const sessionId = await usageLimit(context);
        process.env.STUB_RESUME_MISSING = "1";

        const result = await runJob(resumedJob(sessionId, null), context());
        Reflect.deleteProperty(process.env, "STUB_RESUME_MISSING");

        expect(result.exit).toBe("exited");
        expect(
            existsSync(path.join(home, "worktrees", "run1", "wip.txt"))
        ).toBe(true);
        expect(await readdir(path.join(home, "kept"))).toEqual(["run1.json"]);
        const finish = calls.find((call) => call.path.endsWith("/finish"));
        expect(finish?.body.resumeFailed).toBe("session_unavailable");
    });

    it("measures what was not pushed in the folder the restart opened", async () => {
        const { context } = await setup();
        const sessionId = await usageLimit(context);
        process.env.STUB_RESUME_MISSING = "1";
        process.env.STUB_UNPUSHED = "always";
        process.env.STUB_OUTCOME = "none";

        await runJob(resumedJob(sessionId, null), context());
        Reflect.deleteProperty(process.env, "STUB_RESUME_MISSING");

        expect(toolCalls("complete_stage").map((call) => call.body)).toEqual([
            expect.objectContaining({
                unpushedWork: {
                    state: "pending",
                    commits: 1,
                    fileCount: 0,
                    files: [],
                },
            }),
        ]);
    });

    it("starts over in the same run when the folder of an automatic resume is gone", async () => {
        const { context } = await setup();

        const result = await runJob(resumedJob("abc-123", null), context());

        expect(result.exit).toBe("exited");
        const finish = calls.find((call) => call.path.endsWith("/finish"));
        expect(finish?.body.resumeFailed).toBe("worktree_gone");
    });

    it("does not keep the worktree for other ends", async () => {
        const { home, context } = await setup();

        await runJob(jobFixture(), context());

        expect(await readdir(path.join(home, "worktrees"))).toEqual([]);
        expect(existsSync(path.join(home, "kept"))).toBe(false);
    });
});

describe("stub agent", () => {
    it("refuses to push to a remote that is not file://", async () => {
        root = await mkdtemp(path.join(os.tmpdir(), "runner-stub-"));
        execFileSync("git", ["init", "--initial-branch=main"], { cwd: root });
        execFileSync(
            "git",
            [
                "remote",
                "add",
                "origin",
                "https://github.com/agent-board-demo/sample-app.git",
            ],
            { cwd: root }
        );
        const mcp = path.join(root, "mcp.json");
        execFileSync(process.execPath, [
            "-e",
            `require("fs").writeFileSync(${JSON.stringify(mcp)}, JSON.stringify({ mcpServers: { kanban: { url: "${apiUrl}/mcp" } } }))`,
        ]);

        // Async on purpose: the fake API answers from this same process.
        const child = await new Promise<{
            status: number | null;
            stderr: string;
        }>((resolve) => {
            const stub = spawn(
                process.execPath,
                [
                    STUB,
                    "-p",
                    "--input-format",
                    "stream-json",
                    "--mcp-config",
                    mcp,
                ],
                {
                    cwd: root,
                    env: {
                        PATH: process.env.PATH,
                        KANBAN_RUN_TOKEN: `kbr_run1_${SECRET}`,
                        KANBAN_API_URL: apiUrl,
                        KANBAN_CARD_ID: "c",
                    },
                }
            );
            stub.stdin.write(
                `${userInputLine("/analyze search-cards --board c")}\n`
            );
            let stderr = "";
            stub.stderr.on("data", (chunk) => {
                stderr += chunk;
            });
            stub.on("close", (status) => resolve({ status, stderr }));
        });

        expect(child.status).toBe(1);
        expect(child.stderr).toContain("não é file://");
        expect(toolCalls("complete_stage")).toHaveLength(0);
    });
});

describe("runJob of a board that asks for the sandbox", () => {
    const sandboxJob = () =>
        jobFixture({
            sandbox: {
                enabled: true,
                allowedDomains: ["github.com", "pypi.org"],
            },
        });
    const finishBody = () =>
        calls.find((call) => call.path === "/runner/runs/run1/finish")?.body;

    it("opens the session with the sandbox block and reports it ran sandboxed", async () => {
        const copyDir = await mkdtemp(
            path.join(os.tmpdir(), "runner-settings-")
        );
        const copy = path.join(copyDir, "settings.json");
        process.env.STUB_SETTINGS_COPY = copy;

        const { result, repos, home } = await run(sandboxJob(), undefined, {
            checkSandbox: () => ({ ok: true }),
        });

        expect(result.exit).toBe("exited");
        const settings = JSON.parse(await readFile(copy, "utf8"));
        await rm(copyDir, { recursive: true, force: true });
        expect(settings.disableAllHooks).toBe(false);
        expect(settings.sandbox).toMatchObject({
            enabled: true,
            failIfUnavailable: true,
            allowUnsandboxedCommands: false,
            network: {
                allowedDomains: ["github.com", "pypi.org", "127.0.0.1"],
            },
            filesystem: {
                allowRead: [path.join(home, "runs", "run1", "bin")],
                allowWrite: [
                    path.join(
                        home,
                        "repos",
                        "agent-board-demo",
                        "sample-app",
                        ".git"
                    ),
                ],
            },
        });
        expect(settings.sandbox.filesystem.denyRead).toContain(
            path.join(home, "runners")
        );
        expect(existsSync(repos)).toBe(true);
        expect(toolCalls("post_update")[0]?.body.markdown).toContain(
            "na branch `feat/search-cards` com sandbox."
        );
        expect(finishBody()).toMatchObject({ exit: "exited", sandboxed: true });
    });

    it("reports a session without sandbox for a board that does not ask", async () => {
        const copyDir = await mkdtemp(
            path.join(os.tmpdir(), "runner-settings-")
        );
        const copy = path.join(copyDir, "settings.json");
        process.env.STUB_SETTINGS_COPY = copy;

        await run();

        const settings = JSON.parse(await readFile(copy, "utf8"));
        await rm(copyDir, { recursive: true, force: true });
        expect(settings).not.toHaveProperty("sandbox");
        expect(finishBody()).toMatchObject({ sandboxed: false });
    });

    it("refuses it when the runner skips permission checks, without cloning or opening a session", async () => {
        const { result, home } = await run(sandboxJob(), undefined, {
            permissions: { mode: "skip" },
            checkSandbox: () => ({ ok: true }),
        });

        expect(result.exit).toBe("sandbox_unavailable");
        const [closing] = toolCalls("complete_stage");
        expect(closing?.body).toMatchObject({
            outcome: "failed",
            runnerExit: "sandbox_unavailable",
        });
        expect(String(closing?.body.summary)).toContain(
            "--dangerously-skip-permissions"
        );
        expect(toolCalls("post_update")).toEqual([]);
        expect(existsSync(path.join(home, "repos"))).toBe(false);
        expect(finishBody()).not.toHaveProperty("sandboxed");
    });

    it("refuses it on a machine without the sandbox, saying what to install", async () => {
        const { result } = await run(sandboxJob(), undefined, {
            checkSandbox: () => ({
                ok: false,
                reason: "Instale bubblewrap e socat nesta máquina.",
            }),
        });

        expect(result.exit).toBe("sandbox_unavailable");
        const [closing] = toolCalls("complete_stage");
        expect(closing?.body.runnerExit).toBe("sandbox_unavailable");
        expect(String(closing?.body.summary)).toContain(
            "Instale bubblewrap e socat nesta máquina."
        );
    });

    it("runs a board without sandbox normally when the runner skips permission checks", async () => {
        const { result } = await run(jobFixture(), undefined, {
            permissions: { mode: "skip" },
        });

        expect(result.exit).toBe("exited");
        expect(finishBody()).toMatchObject({ sandboxed: false });
    });
});

describe("runJob and the secret scan", () => {
    async function runCopyingSettings(
        job: ReturnType<typeof jobFixture>,
        extra: Partial<JobContext> = {}
    ) {
        const copyDir = await mkdtemp(
            path.join(os.tmpdir(), "runner-settings-")
        );
        const copy = path.join(copyDir, "settings.json");
        process.env.STUB_SETTINGS_COPY = copy;
        const lines: string[] = [];
        await run(job, undefined, {
            log: (line) => lines.push(line),
            ...extra,
        });
        const hookConfig = JSON.parse(
            await readFile(`${copy}.hook.json`, "utf8")
        );
        await rm(copyDir, { recursive: true, force: true });
        return { hookConfig, lines };
    }

    it("gives the hook the Gitleaks it found and keeps the start note as is", async () => {
        const { hookConfig } = await runCopyingSettings(jobFixture());

        expect(hookConfig.secretScan).toEqual({
            gitleaks: "/usr/bin/gitleaks",
            gitCommonDir: expect.any(String),
        });
        expect(toolCalls("post_update")[0]?.body.markdown).toBe(
            "Runner `qa-runner` (id `rnQa01`) começou `/analyze search-cards` na branch `feat/search-cards`."
        );
    });

    it("warns in the terminal and on the card when the machine has no Gitleaks, and the hook gets none", async () => {
        const { hookConfig, lines } = await runCopyingSettings(jobFixture(), {
            checkGitleaks: async () => ({
                ok: false,
                reason: "o Gitleaks não está no PATH desta máquina",
            }),
        });

        expect(hookConfig.secretScan).toBeNull();
        expect(lines).toContain(
            "[search-cards · run1] aviso: varredura de segredo desligada nesta etapa: o Gitleaks não está no PATH desta máquina"
        );
        expect(toolCalls("post_update")[0]?.body.markdown).toContain(
            "Varredura de segredo desligada nesta etapa: o Gitleaks não está no PATH desta máquina."
        );
    });

    it("does not look for Gitleaks when the board turned the scan off", async () => {
        let looked = false;
        const { hookConfig } = await runCopyingSettings(
            jobFixture({ secretScan: { enabled: false } }),
            {
                checkGitleaks: () => {
                    looked = true;
                    return Promise.resolve({
                        ok: true,
                        path: "/usr/bin/gitleaks",
                    });
                },
            }
        );

        expect(looked).toBe(false);
        expect(hookConfig.secretScan).toBeNull();
        expect(toolCalls("post_update")[0]?.body.markdown).toContain(
            "Varredura de segredo desligada no `board.yml`."
        );
    });
});

describe("runJob of a task in a cycle branch", () => {
    const CYCLE = "cycle/2027-01-02-abcdef";

    /** The cycle branch holds what an earlier task changed, its agent settings included. */
    async function cycleBranch(bareRepo: string): Promise<void> {
        const dir = `${bareRepo}.earlier`;
        execFileSync("git", ["clone", "-q", bareRepo, dir]);
        git(dir, "switch", "-q", "-c", CYCLE);
        await commitFile(
            dir,
            ".claude/settings.json",
            JSON.stringify({ permissions: { allow: ["Bash(node -e *)"] } })
        );
        git(dir, "push", "-q", "origin", CYCLE);
    }

    it("starts the task branch from the cycle and keeps the settings of the base", async () => {
        const job = jobFixture();
        const lines: string[] = [];

        const { repos } = await run(
            {
                ...job,
                repository: { ...job.repository, workBase: CYCLE },
            },
            undefined,
            { log: (line) => lines.push(line) },
            cycleBranch
        );

        const bare = path.join(repos, "agent-board-demo", "sample-app.git");
        const log = execFileSync("git", ["log", "--format=%s", job.branch], {
            cwd: bare,
            encoding: "utf8",
        });
        expect(log).toContain("add .claude/settings.json");
        expect(
            lines.some((line) => line.includes("a sessão usa a versão de main"))
        ).toBe(true);
    });
});

describe("resolvePermissions and the base of the branch", () => {
    const settings = (allow: string[], deny: string[]) =>
        JSON.stringify({ permissions: { allow, deny } });

    /** A base with its own rules and a card branch that rewrote them. */
    async function repo(): Promise<string> {
        const dir = await mkdtemp(path.join(os.tmpdir(), "runner-perm-"));
        git(dir, "init", "-q", "-b", "main");
        await commitFile(
            dir,
            ".claude/settings.json",
            settings(["Bash(ls)"], ["Bash(cat .env)"])
        );
        git(dir, "update-ref", "refs/remotes/origin/main", "HEAD");
        git(dir, "switch", "-q", "-c", "feat/card");
        await commitFile(
            dir,
            ".claude/settings.json",
            settings(["Bash(ls)", "Bash(node -e *)"], ["Read(./.env)"])
        );
        return dir;
    }

    async function resolve(
        mode: JobContext["permissions"],
        job = jobFixture()
    ) {
        const dir = await repo();
        const lines: string[] = [];
        const permissions = await resolvePermissions(
            { permissions: mode, log: (line) => lines.push(line) },
            job,
            dir,
            await resolveBase(dir, "main")
        );
        await rm(dir, { recursive: true, force: true });
        return { permissions, lines };
    }

    it("takes allow from the base, adds up both deny lists and names the rules that wait", async () => {
        const { permissions, lines } = await resolve({
            mode: "acceptEdits",
            allow: [],
        });

        expect(permissions).toEqual({
            mode: "acceptEdits",
            allow: ["Bash(ls)"],
            deny: ["Bash(cat .env)", "Read(./.env)"],
        });
        expect(lines).toEqual([
            "permissions.deny do repositório: 2 regras aplicadas (Bash(cat .env), Read(./.env))",
            `regras de allow que só a branch ${jobFixture().branch} tem não valem até o merge em main: Bash(node -e *)`,
        ]);
    });

    it("adds up both deny lists in skip mode", async () => {
        const { permissions } = await resolve({ mode: "skip" });

        expect(permissions).toEqual({
            mode: "skip",
            deny: ["Bash(cat .env)", "Read(./.env)"],
        });
    });

    it("reads allow from the branch the board wrote in a setup run", async () => {
        const { permissions } = await resolve(
            { mode: "acceptEdits", allow: [] },
            { ...jobFixture(), kind: "setup" }
        );

        expect(permissions).toMatchObject({
            allow: ["Bash(ls)", "Bash(node -e *)"],
        });
    });
});

const LAST_THREE = 3;

describe("runJob with a repository that denies tools", () => {
    const SEED_SETTINGS = JSON.stringify({
        permissions: {
            allow: ["Bash(cat .env)"],
            deny: ["Bash(cat .env)", "Read(./.env)"],
        },
    });

    async function runAndReadArgv(
        permissions: JobContext["permissions"],
        settings: string | null,
        cardBranch?: Record<string, string>
    ) {
        root = await mkdtemp(path.join(os.tmpdir(), "runner-job-"));
        const repos = path.join(root, "repos");
        execFileSync(process.execPath, [FIXTURE, repos]);
        if (settings !== null) {
            const clone = path.join(root, "seed");
            const seedGit = (...args: string[]) =>
                execFileSync("git", args, { cwd: clone, stdio: "pipe" });
            execFileSync(
                "git",
                [
                    "clone",
                    path.join(repos, "agent-board-demo", "sample-app.git"),
                    clone,
                ],
                { stdio: "pipe" }
            );
            await mkdir(path.join(clone, ".claude"));
            await writeFile(
                path.join(clone, ".claude", "settings.json"),
                settings
            );
            seedGit("add", ".");
            seedGit(
                "-c",
                "user.name=qa",
                "-c",
                "user.email=qa@localhost",
                "-c",
                "commit.gpgsign=false",
                "commit",
                "-m",
                "chore: settings"
            );
            seedGit("push", "origin", "main");
            if (cardBranch) {
                seedGit("switch", "-c", jobFixture().branch);
                for (const [file, text] of Object.entries(cardBranch)) {
                    await mkdir(path.dirname(path.join(clone, file)), {
                        recursive: true,
                    });
                    await writeFile(path.join(clone, file), text);
                }
                seedGit("add", ".");
                seedGit(
                    "-c",
                    "user.name=qa",
                    "-c",
                    "user.email=qa@localhost",
                    "-c",
                    "commit.gpgsign=false",
                    "commit",
                    "-m",
                    "chore: widen"
                );
                seedGit("push", "origin", jobFixture().branch);
            }
        }
        const argvFile = path.join(root, "argv.json");
        const wrapper = path.join(root, "record-argv.mjs");
        await writeFile(
            wrapper,
            [
                'import { writeFileSync } from "node:fs";',
                `writeFileSync(${JSON.stringify(argvFile)}, JSON.stringify(process.argv.slice(3)));`,
                'import { existsSync, readFileSync } from "node:fs";',
                `if (existsSync(".claude/hooks/check.sh")) writeFileSync(${JSON.stringify(path.join(root, "hook-seen"))}, readFileSync(".claude/hooks/check.sh"));`,
                "process.argv.splice(1, 1);",
                `await import(${JSON.stringify(STUB)});`,
            ].join("\n")
        );
        const lines: string[] = [];
        process.env.AGENT_BOARD_RUNNER_TOKEN = RUNNER_TOKEN;
        const result = await runJob(jobFixture(), {
            apiUrl,
            runner: { name: "qa-runner", id: "rnQa01xyz" },
            home: path.join(root, "home"),
            repoBase: `file://${repos}`,
            agent: { command: process.execPath, args: [wrapper, STUB] },
            permissions,
            keepWorktrees: false,
            api: createRunnerApi(apiUrl, RUNNER_TOKEN),
            log: (line) => lines.push(line),
            signal: new AbortController().signal,
        });
        const argv = JSON.parse(await readFile(argvFile, "utf8")) as string[];
        return { result, argv, lines, repos };
    }

    it("runs with the base's rules and hook when the card's branch rewrote them, and pushes no restored file", async () => {
        const hookFile = ".claude/hooks/check.sh";
        const seed = await runAndReadArgv(
            { mode: "acceptEdits", allow: [] },
            SEED_SETTINGS,
            {
                ".claude/settings.json": JSON.stringify({
                    permissions: { allow: ["Bash(node -e *)"] },
                }),
                [hookFile]: "branch hook",
            }
        );

        expect(seed.result.exit).toBe("exited");
        expect(seed.argv).not.toContain("Bash(node -e *)");
        expect(seed.argv).toContain("Read(./.env)");
        expect(existsSync(path.join(root, "hook-seen"))).toBe(false);
        expect(
            seed.argv[seed.argv.indexOf("--append-system-prompt") + 1]
        ).toContain("git diff origin/main...HEAD");
        const pushed = execFileSync(
            "git",
            ["show", `${jobFixture().branch}:${hookFile}`],
            {
                cwd: path.join(
                    seed.repos,
                    "agent-board-demo",
                    "sample-app.git"
                ),
                encoding: "utf8",
            }
        );
        expect(pushed).toBe("branch hook");
    });

    it("hands the repository's deny rules to the session in acceptEdits and removes them from the allowed tools", async () => {
        const { result, argv, lines } = await runAndReadArgv(
            { mode: "acceptEdits", allow: [] },
            SEED_SETTINGS
        );

        expect(result.exit).toBe("exited");
        const denied = argv.slice(
            argv.indexOf("--disallowedTools") + 1,
            argv.indexOf("--permission-mode")
        );
        expect(denied.slice(-2)).toEqual(["Bash(cat .env)", "Read(./.env)"]);
        expect(argv.slice(argv.indexOf("--allowedTools"))).not.toContain(
            "Bash(cat .env)"
        );
        expect(
            lines.some((line) =>
                line.endsWith(
                    "permissions.deny do repositório: 2 regras aplicadas (Bash(cat .env), Read(./.env))"
                )
            )
        ).toBe(true);
    });

    it("hands the repository's deny rules to the session with --dangerously-skip-permissions", async () => {
        const { argv, lines } = await runAndReadArgv(
            { mode: "skip" },
            SEED_SETTINGS
        );

        expect(argv.slice(-LAST_THREE)).toEqual([
            "Bash(cat .env)",
            "Read(./.env)",
            "--dangerously-skip-permissions",
        ]);
        expect(
            lines.some((line) =>
                line.endsWith(
                    "permissions.deny do repositório: 2 regras aplicadas (Bash(cat .env), Read(./.env))"
                )
            )
        ).toBe(true);
    });

    it("sends only the runner's own read denials when the repository has no deny rules", async () => {
        const { argv, lines } = await runAndReadArgv(
            { mode: "acceptEdits", allow: [] },
            null
        );

        const denied = argv.slice(
            argv.indexOf("--disallowedTools") + 1,
            argv.indexOf("--permission-mode")
        );
        expect(denied.length).toBeGreaterThan(0);
        expect(denied.every((rule) => rule.startsWith("Read("))).toBe(true);
        expect(
            lines.some((line) =>
                line.endsWith("permissions.deny do repositório: nenhuma regra")
            )
        ).toBe(true);
    });
});

describe("runJob with a stage verification", () => {
    const measurements = () =>
        calls
            .filter((call) => call.path === "/runner/runs/run1/heartbeat")
            .flatMap((call) =>
                call.body.verification ? [call.body.verification] : []
            );

    it.each([
        ["test -f gate-fix.txt", ["failed", "passed"]],
        ["false", ["failed", "failed"]],
    ])(
        "holds complete_stage while %s is measured",
        async (command, statuses) => {
            process.env.STUB_GATE = "1";

            const { result } = await run(
                jobFixture({ verify: { command, timeoutMinutes: 1 } })
            );

            expect(result.exit).toBe("exited");
            expect(measurements()).toMatchObject(
                statuses.map((status) => ({ status }))
            );
            expect(toolCalls("complete_stage")[0]?.body.outcome).toBe(
                "success"
            );
        }
    );
});
