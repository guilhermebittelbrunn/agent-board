#!/usr/bin/env node
/**
 * Test agent for the local runner: stands in for `claude -p` without any paid call. It walks
 * the same path a real session does — reads the card, posts an update, commits and pushes a
 * file, closes the stage — and prints a fake `stream-json` so the runner counts turns.
 *
 * It refuses to push anywhere but a `file://` remote, so it can never touch a real
 * repository.
 *
 * Like `claude -p --input-format stream-json`, it takes the prompt from the first input line,
 * echoes every line it takes as a replay and exits only once its input closes.
 *
 * A prompt without a slug (`/spec --board <id>`) is a discovery: it reads `get_discovery`, sends
 * one proposal naming the state of its checkout, commits nothing and closes the stage.
 *
 * Env: STUB_TURNS (default 3), STUB_OUTCOME or STUB_OUTCOME_<STAGE> (success, needs_input,
 * needs_rework, failed, none), STUB_HANG=1 to wait for a signal, STUB_USAGE_LIMIT=<message> to end
 * the session the way the CLI does when the subscription's allowance runs out, STUB_CLI_ERROR=<code>
 * to end it on an API error, STUB_SESSION=1
 * to give every turn a text, a Bash call with a description and a subagent call, with a runner
 * token, a GitHub token and an API_KEY assignment (built here, so no secret sits in the repo) in
 * the first text and markup in the second. STUB_DENIALS=1 emits five refused calls (one inside a
 * subagent, one the runner blocks, one with a made-up token, one compound command) and a final
 * `result` that repeats them. STUB_LIVE=1 waits for one more input line, a card comment, before
 * closing the stage. STUB_DIRTY_FILE=<name> leaves an uncommitted file; a `--resume` keeps the
 * session id, or with STUB_RESUME_MISSING=1 fails the way the CLI does for an unknown one.
 * STUB_UNPUSHED=once commits without pushing and pushes after the first refusal of
 * `complete_stage`; STUB_UNPUSHED=always never pushes and insists. STUB_GATE=1 answers a refusal of `complete_stage`
 * with a commit of `gate-fix.txt`, pushed, and tries again.
 */
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";

const argv = process.argv.slice(2);
const flagValue = (flag) => {
    const position = argv.indexOf(flag);
    return position === -1 ? null : argv[position + 1];
};
const fail = (message) => {
    process.stderr.write(`stub-agent: ${message}\n`);
    process.exit(1);
};
const emit = (record) => process.stdout.write(`${JSON.stringify(record)}\n`);

const token = process.env.KANBAN_RUN_TOKEN;
const apiUrl = process.env.KANBAN_API_URL;
const cardId = process.env.KANBAN_CARD_ID;
if (!(token && apiUrl && cardId)) {
    fail("KANBAN_RUN_TOKEN, KANBAN_API_URL e KANBAN_CARD_ID são obrigatórios");
}
if (Object.values(process.env).some((value) => value?.startsWith("kbl_"))) {
    fail("o token do runner chegou ao agente");
}

const mcpPath = flagValue("--mcp-config");
const mcp = JSON.parse(readFileSync(mcpPath ?? "", "utf8"));
if (!mcp.mcpServers?.kanban?.url?.endsWith("/mcp")) {
    fail("--mcp-config não aponta para /mcp");
}

if (process.env.STUB_SETTINGS_COPY) {
    const settingsFile = flagValue("--settings") ?? "";
    writeFileSync(
        process.env.STUB_SETTINGS_COPY,
        readFileSync(settingsFile, "utf8")
    );
    writeFileSync(
        `${process.env.STUB_SETTINGS_COPY}.hook.json`,
        readFileSync(
            path.join(path.dirname(settingsFile), "protected-branch.json"),
            "utf8"
        )
    );
}

let takePrompt;
let takeMessage;
let prompted = false;
const promptLine = new Promise((resolve) => {
    takePrompt = resolve;
});
const liveMessage = new Promise((resolve) => {
    takeMessage = resolve;
});
const stdin = createInterface({ input: process.stdin });
const inputClosed = new Promise((resolve) => stdin.once("close", resolve));
stdin.on("line", (line) => {
    const record = JSON.parse(line);
    emit({ ...record, isReplay: true });
    const text = record.message.content[0].text;
    if (prompted) {
        takeMessage(text);
        return;
    }
    prompted = true;
    takePrompt(text);
});

if (flagValue("--input-format") !== "stream-json") {
    fail("esperava --input-format stream-json");
}
const [command, slug] = (await promptLine).split(" ");

async function tool(name, input) {
    const response = await fetch(`${apiUrl}/agent/tools/${name}`, {
        method: "POST",
        headers: {
            authorization: `Bearer ${token}`,
            "content-type": "application/json",
        },
        body: JSON.stringify(input),
    });
    const body = await response.json().catch(() => null);
    if (!response.ok) {
        fail(`${name} → ${response.status} ${body?.error?.code ?? ""}`);
    }
    return body?.data;
}

const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();

const COMPLETE_STAGE_TOOL = "mcp__kanban__complete_stage";
const UNPUSHED_ATTEMPTS = 6;

/** What the CLI does with a `PreToolUse` hook: a deny keeps the call from the board, `updatedInput` replaces its input. */
function hookedInput(input) {
    const settingsFile = flagValue("--settings");
    const settings = settingsFile
        ? JSON.parse(readFileSync(settingsFile, "utf8"))
        : {};
    const hooks = (settings.hooks?.PreToolUse ?? [])
        .filter((entry) => entry.matcher === COMPLETE_STAGE_TOOL)
        .flatMap((entry) => entry.hooks);
    let asked = input;
    for (const hook of hooks) {
        const output = execFileSync("/bin/sh", ["-c", hook.command], {
            encoding: "utf8",
            input: JSON.stringify({
                hook_event_name: "PreToolUse",
                tool_name: COMPLETE_STAGE_TOOL,
                cwd: process.cwd(),
                tool_input: asked,
            }),
        });
        const answer =
            output === "" ? null : JSON.parse(output).hookSpecificOutput;
        if (answer?.permissionDecision === "deny") {
            return null;
        }
        asked = answer?.updatedInput ?? asked;
    }
    return asked;
}

const resumed = flagValue("--resume");
if (resumed && process.env.STUB_RESUME_MISSING === "1") {
    emit({
        type: "result",
        subtype: "error_during_execution",
        num_turns: 0,
    });
    fail(`No conversation found with session ID: ${resumed}`);
}
const sessionId = resumed ?? randomUUID();
emit({ type: "system", subtype: "init", session_id: sessionId });

const DEFAULT_TURNS = 3;
const HANG_TICK_MS = 60_000;
const turns = Number(process.env.STUB_TURNS ?? DEFAULT_TURNS);

const SECRET_PAIRS = 20;
const withSession = process.env.STUB_SESSION === "1";

function sessionTexts(turn) {
    if (turn === 1) {
        const secrets = [
            `kbr${"_"}run1${"_"}${"A1".repeat(SECRET_PAIRS)}`,
            `gh${"p"}_${"B2".repeat(SECRET_PAIRS)}`,
            `API_KEY${"="}${"c3".repeat(SECRET_PAIRS)}`,
        ];
        return `Chaves vistas no ambiente: ${secrets.join(" ")}`;
    }
    if (turn === 2) {
        return "Texto com <b>x</b> e **y** e https://example.com/a";
    }
    return `Passo ${turn} do agente de teste.`;
}

function emitSessionTurn(turn, firstTool) {
    const message = (content, parent = null) =>
        emit({
            type: "assistant",
            parent_tool_use_id: parent,
            session_id: sessionId,
            message: { id: `msg_${turn}`, content },
        });
    message([{ type: "text", text: sessionTexts(turn) }]);
    message([
        {
            type: "tool_use",
            id: `tool_${turn}`,
            name: turn === 1 ? firstTool : "Bash",
            input: { description: `Passo ${turn}: rodar o comando de teste` },
        },
    ]);
    message(
        [
            {
                type: "tool_use",
                id: `sub_${turn}`,
                name: "Read",
                input: { file_path: `src/sub-${turn}.ts` },
            },
            {
                type: "text",
                text: "Texto do subagente, que não deve aparecer.",
            },
        ],
        `tool_${turn}`
    );
}

function emitTurns(firstTool) {
    for (let turn = 1; turn <= turns; turn += 1) {
        if (withSession) {
            emitSessionTurn(turn, firstTool);
            continue;
        }
        emit({
            type: "assistant",
            parent_tool_use_id: null,
            session_id: sessionId,
            message: {
                id: `msg_${turn}`,
                content: [
                    {
                        type: "tool_use",
                        name: turn === 1 ? firstTool : "Bash",
                    },
                ],
            },
        });
    }
}

if (slug === "--board") {
    await tool("get_discovery", { discoveryId: cardId });
    emitTurns("mcp__kanban__get_discovery");
    const checkout = git("rev-parse", "--abbrev-ref", "HEAD");
    await tool("propose_spec", {
        discoveryId: cardId,
        slug: "stub-proposal",
        title: "Proposta do agente de teste",
        summary: `checkout=${checkout}`,
        specMarkdown: "---\nid: stub-proposal\nstatus: proposed\n---\n# Stub",
        value: "low",
        effort: "small",
        evidence: [
            {
                kind: "code",
                text: "Lido pelo agente de teste.",
                ref: "README.md:1",
            },
        ],
    });
    const discoveryOutcome = process.env.STUB_OUTCOME ?? "success";
    if (discoveryOutcome !== "none") {
        await tool("complete_stage", {
            cardId,
            stage: "spec",
            outcome: discoveryOutcome,
            summary: "1 proposta enviada.",
        });
    }
    emit({
        type: "result",
        subtype: "success",
        total_cost_usd: 0,
        num_turns: turns,
        session_id: sessionId,
    });
    await inputClosed;
    process.exit(0);
}

const view = await tool("get_card", { cardId });
const stage = view.run.stageKey;
const ref = { cardId, stage };

emitTurns("mcp__kanban__get_card");

function emitDenials() {
    const fakeToken = `gh${"p"}_${"D4".repeat(SECRET_PAIRS - 2)}`;
    const calls = [
        ["Bash", { command: "pnpm --filter app e2e" }, null],
        ["Bash", { command: "pnpm --filter app e2e" }, "sub_parent"],
        [
            "Read",
            { file_path: path.join(os.homedir(), ".ssh", "id_ed25519") },
            null,
        ],
        ["Bash", { command: `GITHUB_TOKEN=${fakeToken} gh pr list` }, null],
        ["Bash", { command: "cd apps/app && pnpm e2e" }, null],
    ];
    const ids = calls.map(([, , parent], index) => {
        const id = `deny_${index + 1}`;
        return { id, parent };
    });
    calls.forEach(([name, input], index) => {
        const { id, parent } = ids[index];
        emit({
            type: "assistant",
            parent_tool_use_id: parent,
            session_id: sessionId,
            message: {
                id: `msg_${id}`,
                content: [{ type: "tool_use", id, name, input }],
            },
        });
        emit({
            type: "system",
            subtype: "permission_denied",
            tool_name: name,
            tool_use_id: id,
            session_id: sessionId,
        });
    });
    emit({
        type: "result",
        subtype: "success",
        session_id: sessionId,
        permission_denials: ids.map(({ id }) => ({ tool_use_id: id })),
    });
}

if (process.env.STUB_DENIALS === "1") {
    emitDenials();
}

if (process.env.STUB_DIRTY_FILE) {
    writeFileSync(process.env.STUB_DIRTY_FILE, "uncommitted\n");
}

if (process.env.STUB_USAGE_LIMIT) {
    emit({
        type: "result",
        subtype: "success",
        is_error: true,
        result: process.env.STUB_USAGE_LIMIT,
        session_id: sessionId,
    });
    process.exit(1);
}

if (process.env.STUB_CLI_ERROR) {
    emit({
        type: "assistant",
        parent_tool_use_id: null,
        error: process.env.STUB_CLI_ERROR,
        message: {
            id: "msg_cli_error",
            model: "<synthetic>",
            content: [{ type: "text", text: "API Error" }],
        },
    });
    emit({
        type: "result",
        subtype: "success",
        is_error: true,
        result: "API Error",
        session_id: sessionId,
    });
    process.exit(1);
}

if (process.env.STUB_HANG === "1") {
    await new Promise(() => setInterval(() => null, HANG_TICK_MS));
}

if (process.env.STUB_LIVE === "1") {
    await liveMessage;
}

await tool("post_update", {
    ...ref,
    markdown: `Agente de teste rodando \`${command} ${slug}\`.`,
});

const remote = git("remote", "get-url", "origin");
if (!remote.startsWith("file://")) {
    fail(`push recusado: o remoto ${remote} não é file://`);
}
const file = path.join("docs", "features", slug, "runner-smoke", `${stage}.md`);
mkdirSync(path.dirname(file), { recursive: true });
writeFileSync(
    file,
    `# ${command} ${slug}\n\nEscrito pelo agente de teste do runner.\n`
);
function commit(added, message) {
    git("add", added);
    git(
        "-c",
        "user.name=runner-stub",
        "-c",
        "user.email=runner-stub@localhost",
        "-c",
        "commit.gpgsign=false",
        "commit",
        "--allow-empty",
        "-m",
        message
    );
}
commit(file, `docs(features): ${slug} ${stage} smoke`);
const push = () => git("push", "-u", "origin", view.run.branch);
const unpushed = process.env.STUB_UNPUSHED;
if (!unpushed) {
    push();
}

async function completeStage(input) {
    for (let attempt = 1; attempt <= UNPUSHED_ATTEMPTS; attempt += 1) {
        const asked = hookedInput(input);
        if (asked !== null) {
            await tool("complete_stage", asked);
            return;
        }
        if (unpushed === "once") {
            push();
        }
        if (process.env.STUB_GATE === "1") {
            writeFileSync("gate-fix.txt", "fixed\n");
            commit("gate-fix.txt", "fix: what the gate asked for");
            push();
        }
    }
}

const outcome =
    process.env[`STUB_OUTCOME_${stage.toUpperCase().replaceAll("-", "_")}`] ??
    process.env.STUB_OUTCOME ??
    "success";

if (outcome !== "none") {
    if (outcome === "needs_input") {
        await tool("ask", {
            ...ref,
            questions: [
                {
                    question: "Qual caminho a etapa deve seguir?",
                    header: "Caminho",
                    options: [
                        {
                            label: "Seguir o plano",
                            description: "Mantém o que já foi decidido.",
                        },
                        {
                            label: "Reduzir o escopo",
                            description: "Entrega só o essencial.",
                        },
                    ],
                    recommended: 0,
                },
            ],
        });
    }
    await completeStage({
        ...ref,
        outcome,
        summary: [
            `### ${command} — agente de teste: ${outcome}`,
            "",
            "**O que foi feito:** um arquivo de prova commitado e enviado ao repositório local.",
            "**Decisões tomadas sem você:** nenhuma.",
            `**Commits:** \`${git("rev-parse", "--short", "HEAD")}\` docs(features): ${slug} ${stage} smoke`,
            "**Verificação:** nenhuma; agente de teste.",
            "**Pendências:** nenhuma.",
        ].join("\n"),
    });
}

emit({
    type: "result",
    subtype: "success",
    total_cost_usd: 0,
    num_turns: turns,
    session_id: sessionId,
});
await inputClosed;
process.exit(0);
