import path from "node:path";
import type { RunnerJob, RunResumeReason } from "@repo/kanban-contract";
import { workBaseOf } from "./job.ts";
import type { HookConfig } from "./protected-branch-hook.ts";
import { readDenyRules } from "./sandbox.ts";
import {
    COMPLETE_STAGE_TOOL,
    type UnpushedWorkScope,
} from "./unpushed-work.ts";

const TRAILING_SLASH = /\/$/;
const HOOK_TIMEOUT_SECONDS = 60;

export const RUNNER_TOKEN_ENV = "AGENT_BOARD_RUNNER_TOKEN";

/**
 * Without it `claude -p` waits only 10 minutes for background tasks after the last turn and
 * then kills them. `0` waits for them and wakes the agent when they finish; the stage deadline
 * still bounds the session.
 */
export const BACKGROUND_WAIT_ENV = "CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS";

/**
 * `acceptEdits` plus the repository's own allow list (and what board mode needs) is the
 * default: a command outside the list is refused and the stage tends to stop, which is the
 * safe failure. Skipping every
 * permission check only happens when the person asked for it by name.
 */
export type AgentPermissions =
    | { mode: "acceptEdits"; allow: string[]; deny?: string[] }
    | { mode: "skip"; deny?: string[] };

/** What a continuation tells the session it resumes; the rest of the stage is already in the conversation. */
export const CONTINUE_PROMPT =
    "Você parou no limite de turnos desta etapa. Antes de retomar, chame get_card e leve em conta os comentários de feedback.comments. Depois continue de onde parou, sem refazer a exploração: termine o que falta, faça commit e push na branch do card e encerre com complete_stage.";

const RESUME_TASK =
    "Chame get_card, confira git status e git log na branch do card e continue de onde parou, sem refazer a exploração: termine o que falta, faça commit e push e encerre com complete_stage.";

function resumePrompt(reason: RunResumeReason | undefined): string {
    if (reason === "usage_limited") {
        return `A sessão parou porque o limite de uso acabou, e ele já voltou. ${RESUME_TASK}`;
    }
    if (reason === "timeout") {
        return `A sessão foi interrompida pelo prazo da etapa, talvez no meio de um comando. O prazo foi renovado. ${RESUME_TASK}`;
    }
    return CONTINUE_PROMPT;
}

/**
 * Only the expected fields: the spec and the answers reach the agent through `get_card`.
 * `--cycle` tells the agent nobody answers before the cycle ends, so it decides on its own.
 */
export function buildPrompt(job: RunnerJob): string {
    if (job.resume) {
        return resumePrompt(job.resume.reason);
    }
    const prompt = {
        discovery: `${job.command} --board ${job.cardId}`,
        audit: `${job.command} --sync --board ${job.cardId}`,
        setup: `${job.command} --board ${job.cardId}`,
        cycle: `${job.command} --board ${job.cardId}`,
        card: `${job.command} ${job.slug} --board ${job.cardId}`,
    }[job.kind];
    return job.cycleId === null ? prompt : `${prompt} --cycle ${job.cycleId}`;
}

const GIT_WRITE_TOOLS = ["Bash(git commit:*)", "Bash(git push:*)"];
const WEB_TOOLS = ["WebSearch", "WebFetch"];
// `gh api` stays out: it takes `-X POST` and would write to the repository with the person's token.
const GH_READ_TOOLS = [
    "Bash(gh run view:*)",
    "Bash(gh run list:*)",
    "Bash(gh pr checks:*)",
];

/**
 * What board mode needs whatever the repository allows: the tools of the `kanban` server the
 * runner itself configures, bringing the base into the card's branch, and committing and pushing
 * that branch at the end of every stage. A repository's allow list rarely names these, and
 * without them the session can neither read its card, merge the base nor close the stage.
 */
export function boardModeTools(
    job: Pick<RunnerJob, "branch" | "kind" | "discovery" | "repository">
): string[] {
    if (job.kind === "discovery") {
        return job.discovery?.webSearch
            ? ["mcp__kanban", ...WEB_TOOLS]
            : ["mcp__kanban"];
    }
    const base = workBaseOf(job);
    if (job.kind === "audit" || job.kind === "setup") {
        return [
            "mcp__kanban",
            "Bash(git add:*)",
            "Bash(git mv:*)",
            "Bash(git commit:*)",
            "Bash(git push)",
            `Bash(git push origin ${job.branch})`,
            `Bash(git push -u origin ${job.branch})`,
            ...baseMergeTools(base),
        ];
    }
    return [
        "mcp__kanban",
        `Bash(${UPLOAD_COMMAND}:*)`,
        "Bash(git add:*)",
        "Bash(git commit:*)",
        "Bash(git push)",
        `Bash(git push origin ${job.branch})`,
        `Bash(git push -u origin ${job.branch})`,
        ...GH_READ_TOOLS,
        ...baseMergeTools(base),
    ];
}

/**
 * The exact commands the board-mode rule and `/resolve-conflicts` run to bring the base into the
 * card's branch at the start of a stage. Only these: a broader `git merge:*` would let a session
 * merge any branch into the card's.
 */
function baseMergeTools(base: string): string[] {
    return [
        "Bash(git pull --ff-only)",
        "Bash(git fetch origin)",
        `Bash(git fetch origin ${base})`,
        `Bash(git merge --no-edit origin/${base})`,
        "Bash(git merge --abort)",
    ];
}

/**
 * No session reads the runner's secrets with the Read tool. A discovery reads the repository
 * and reports through `propose_spec`: it never commits, and it only searches the web when the
 * person asked for it and the board allows it. An audit commits and pushes its own branch but
 * never reaches the web. A denial holds in every permission mode,
 * `--dangerously-skip-permissions` included.
 */
export function deniedTools(
    job: Pick<RunnerJob, "kind" | "discovery">,
    home: string
): string[] {
    const reads = readDenyRules(home);
    if (job.kind === "card") {
        return reads;
    }
    if (job.kind === "audit" || job.kind === "setup") {
        return [...reads, ...WEB_TOOLS];
    }
    return job.discovery?.webSearch
        ? [...reads, ...GIT_WRITE_TOOLS]
        : [...reads, ...GIT_WRITE_TOOLS, ...WEB_TOOLS];
}

/**
 * Headless `claude -p` ends the session once the main agent ends its turn: a subagent left in
 * the background is killed and the stage closes without `complete_stage`. The stage can only
 * commit and report after its subagent returns, so it has to wait for it in the same turn.
 */
export const FOREGROUND_SUBAGENTS_PROMPT =
    "Esta sessão roda sem ninguém no teclado e termina quando você encerra o turno. Ao usar a ferramenta Agent, passe sempre run_in_background: false e espere o resultado no mesmo turno; nunca encerre o turno aguardando um subagent ou um comando em segundo plano.";

export const baseConfigPrompt = (baseBranch: string) =>
    `Esta branch mudou a configuração do agente (.claude/settings.json, .claude/settings.local.json, .claude/hooks/ ou .mcp.json), e o disco mostra a versão da branch base, que é a que vale nesta sessão. A mudança da branch continua no commit: leia com git show HEAD:<arquivo> e compare com git diff origin/${baseBranch}...HEAD. O que uma sessão anterior deixou sem commit está no índice (git diff --cached) e entra no próximo commit. Não refaça a mudança, não a trate como perdida e não force esses arquivos para dentro de um commit: o git ignora o que você editar neles no disco. Um teste que lê esses arquivos mede a versão da base. Se a etapa precisar mudar um deles de novo, não mude e diga isso nas pendências do relatório.`;

/** The `--settings` file of the session and the runner's home, whose secrets the session may not read. */
export type SessionFiles = {
    settingsPath: string;
    runnerHome: string;
    /** Added to the system prompt when the disk does not show the branch's agent config. */
    configNote?: string;
};

export function buildAgentArgs(
    job: RunnerJob,
    mcpConfigPath: string,
    permissions: AgentPermissions,
    { settingsPath, runnerHome, configNote }: SessionFiles
): string[] {
    // The prompt goes through the input, which stays open for card comments.
    const args = [
        "-p",
        "--input-format",
        "stream-json",
        "--replay-user-messages",
        ...(job.resume ? ["--resume", job.resume.sessionId] : []),
        "--model",
        job.model,
        "--effort",
        job.effort,
        "--output-format",
        "stream-json",
        "--verbose",
        "--max-turns",
        String(job.maxTurns),
        "--mcp-config",
        mcpConfigPath,
        "--append-system-prompt",
        [FOREGROUND_SUBAGENTS_PROMPT, configNote].filter(Boolean).join(" "),
        "--settings",
        settingsPath,
    ];
    // `--disallowedTools` takes every argument after it, so it comes before the next flag.
    const denied = [
        ...new Set([
            ...deniedTools(job, runnerHome),
            ...(permissions.deny ?? []),
        ]),
    ];
    const denial = ["--disallowedTools", ...denied];
    if (permissions.mode === "skip") {
        return [...args, ...denial, "--dangerously-skip-permissions"];
    }
    const allowed = [
        ...new Set([...boardModeTools(job), ...permissions.allow]),
    ].filter((rule) => !denied.includes(rule));
    // `--allowedTools` takes every argument after it, so it has to come last.
    return [
        ...args,
        ...denial,
        "--permission-mode",
        "acceptEdits",
        "--allowedTools",
        ...allowed,
    ];
}

/**
 * The agent gets the run's token, never the runner's: a session that leaks its token can
 * only write to its own card until the stage's deadline.
 */
export function buildAgentEnv(
    base: NodeJS.ProcessEnv,
    job: RunnerJob,
    apiUrl: string
): NodeJS.ProcessEnv {
    const env: NodeJS.ProcessEnv = {};
    for (const [key, value] of Object.entries(base)) {
        if (key === RUNNER_TOKEN_ENV || value?.startsWith("kbl_")) {
            continue;
        }
        env[key] = value;
    }
    return {
        ...withGitConfig(env, "push.default", "simple"),
        [BACKGROUND_WAIT_ENV]: "0",
        KANBAN_RUN_TOKEN: job.runToken,
        KANBAN_API_URL: apiUrl,
        KANBAN_CARD_ID: job.cardId,
    };
}

const AGENT_CREDENTIALS = new Set([
    "CLAUDE_CODE_OAUTH_TOKEN",
    "ANTHROPIC_API_KEY",
    "ANTHROPIC_AUTH_TOKEN",
]);

/** The stage's `verify` runs outside the session and needs none of the board's or Claude's credentials. */
export function verifyEnv(base: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
    const env: NodeJS.ProcessEnv = {};
    for (const [key, value] of Object.entries(base)) {
        if (
            key === RUNNER_TOKEN_ENV ||
            value?.startsWith("kbl_") ||
            key.startsWith("KANBAN_") ||
            AGENT_CREDENTIALS.has(key)
        ) {
            continue;
        }
        env[key] = value;
    }
    return env;
}

/**
 * `git push` with no arguments is allowed, and with `push.default=matching` in the person's
 * git config it would push every branch of the shared clone that also exists on the remote,
 * other cards' branches included. `simple` pushes only the branch checked out in the worktree.
 * Entries already in the environment are kept; this one is added after them.
 */
function withGitConfig(
    env: NodeJS.ProcessEnv,
    key: string,
    value: string
): NodeJS.ProcessEnv {
    const count = Number.parseInt(env.GIT_CONFIG_COUNT ?? "0", 10);
    const index = Number.isInteger(count) && count > 0 ? count : 0;
    return {
        ...env,
        GIT_CONFIG_COUNT: String(index + 1),
        [`GIT_CONFIG_KEY_${index}`]: key,
        [`GIT_CONFIG_VALUE_${index}`]: value,
    };
}

export const UPLOAD_COMMAND = "agent-board-upload";

export function shellQuote(value: string): string {
    return `'${value.replaceAll("'", "'\\''")}'`;
}

/**
 * Sends a screenshot of the stage to the card. Allowing `curl` itself would let a session
 * steered by card content post files to any host; this script has the board's address, the
 * run's token and the stage written in, so the one thing the agent chooses is the file. The
 * API keeps only PNG, JPEG or WebP, checked from the bytes. The caption goes as
 * `--form-string`: with `-F`, a value starting with `@` or `<` would make curl read a file.
 */
export function uploadScript(
    apiUrl: string,
    runToken: string,
    stageKey: string
): string {
    const endpoint = `${apiUrl.replace(TRAILING_SLASH, "")}/agent/artifacts`;
    return [
        "#!/bin/sh",
        "set -eu",
        'if [ "$#" -lt 1 ] || [ "$#" -gt 2 ]; then',
        `    echo "uso: ${UPLOAD_COMMAND} <arquivo.png> [legenda]" >&2`,
        "    exit 2",
        "fi",
        'case "$1" in *";"*|*","*) echo "nome de arquivo com ; ou , não é aceito" >&2; exit 2;; esac',
        `exec curl -sS --fail-with-body -H ${shellQuote(`Authorization: Bearer ${runToken}`)} \\`,
        `    -F "file=@$1" --form-string ${shellQuote(`stage=${stageKey}`)} --form-string "label=\${2:-}" \\`,
        `    ${shellQuote(endpoint)}`,
        "",
    ].join("\n");
}

/** Puts the run's own bin folder, where the upload script lives, ahead of the person's PATH. */
export function withRunBin(
    env: NodeJS.ProcessEnv,
    binDir: string
): NodeJS.ProcessEnv {
    return {
        ...env,
        PATH: env.PATH ? `${binDir}${path.delimiter}${env.PATH}` : binDir,
    };
}

/**
 * The token is written as is: environment expansion is documented for `.mcp.json`, not for
 * `--mcp-config`. The file lives outside the worktree, readable only by this user, and is
 * removed when the run ends.
 */
export function mcpConfig(apiUrl: string, runToken: string): object {
    return {
        mcpServers: {
            kanban: {
                type: "http",
                url: `${apiUrl.replace(TRAILING_SLASH, "")}/mcp`,
                headers: { Authorization: `Bearer ${runToken}` },
            },
        },
    };
}

/** The board's list; a job from an API that does not send it still protects the base branch. */
export function protectedBranchesOf(
    job: Pick<RunnerJob, "protectedBranches" | "repository">
): string[] {
    const listed =
        Array.isArray(job.protectedBranches) && job.protectedBranches.length > 0
            ? job.protectedBranches
            : [job.repository.baseBranch];
    const { workBase } = job.repository;
    return workBase && !listed.includes(workBase)
        ? [...listed, workBase]
        : listed;
}

/** What the protected branch hook reads at every call: the list, the card and how to reach it. */
export function protectedBranchHookConfig(
    job: RunnerJob,
    apiUrl: string,
    secretScan: HookConfig["secretScan"],
    unpushedWork: UnpushedWorkScope | null
): HookConfig {
    return {
        protectedBranches: protectedBranchesOf(job),
        cardBranch: job.branch,
        kind: job.kind,
        apiUrl,
        runToken: job.runToken,
        cardId: job.cardId,
        stageKey: job.stageKey,
        secretScan,
        unpushedWork,
    };
}

/** A job from an API that predates the switch scans, which is the default. */
export function secretScanOf(
    job: Pick<RunnerJob, "secretScan">
): RunnerJob["secretScan"] {
    return job.secretScan ?? { enabled: true };
}

/** Runs the hook with the runner's own Node, which strips the types of the `.ts` file. */
export function nodeHookCommand(
    nodePath: string,
    hookScript: string,
    ...configPaths: string[]
): string {
    return [
        shellQuote(nodePath),
        "--experimental-strip-types",
        "--disable-warning=ExperimentalWarning",
        shellQuote(hookScript),
        ...configPaths.map(shellQuote),
    ].join(" ");
}

/**
 * Hooks from `--settings` add to the repository's own hooks and their deny holds with
 * `--dangerously-skip-permissions`. A repository's `disableAllHooks: true` would also switch
 * this one off, so the session's settings turn hooks back on. `--settings` also ranks above the
 * repository's settings, so its `sandbox` block cannot be turned off from the repository.
 * Hooks of the same matcher run in parallel, so the `gate` also does the push check itself.
 */
export function sessionSettings(
    hookCommand: string,
    sandbox: object | null,
    checksUnpushedWork: boolean,
    gate: { command: string; timeoutSeconds: number } | null = null
): object {
    const runsHook = (matcher: string) => ({
        matcher,
        hooks: [
            {
                type: "command",
                command: hookCommand,
                timeout: HOOK_TIMEOUT_SECONDS,
            },
        ],
    });
    return {
        ...(sandbox === null ? {} : { sandbox }),
        disableAllHooks: false,
        hooks: {
            PreToolUse: [
                runsHook("Bash"),
                ...(gate === null && checksUnpushedWork
                    ? [runsHook(COMPLETE_STAGE_TOOL)]
                    : []),
                ...(gate === null
                    ? []
                    : [
                          {
                              matcher: COMPLETE_STAGE_TOOL,
                              hooks: [
                                  {
                                      type: "command",
                                      command: gate.command,
                                      timeout: gate.timeoutSeconds,
                                      // Without it Claude Code lets the call through when the hook times out or crashes.
                                      onFailure: "block",
                                  },
                              ],
                          },
                      ]),
            ],
        },
    };
}

export type Permissions = { allow: string[]; deny: string[] };

/** The `permissions` lists of a `.claude/settings.json`; invalid JSON is the same as no rules. */
export function parsePermissions(text: string): Permissions {
    let permissions: Record<string, unknown> | undefined;
    try {
        permissions = (
            JSON.parse(text) as { permissions?: Record<string, unknown> }
        )?.permissions;
    } catch {
        permissions = undefined;
    }
    // A rule starting with `-` would reach the claude command line as one of its flags.
    const rules = (list: unknown): string[] =>
        Array.isArray(list)
            ? list.filter(
                  (rule): rule is string =>
                      typeof rule === "string" && !rule.startsWith("-")
              )
            : [];
    return {
        allow: rules(permissions?.allow),
        deny: rules(permissions?.deny),
    };
}
