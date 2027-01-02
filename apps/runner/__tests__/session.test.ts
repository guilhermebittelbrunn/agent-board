import path from "node:path";
import { describe, expect, it } from "vitest";
import { parseArgs } from "../src/cli.ts";
import { isSafeJob } from "../src/job.ts";
import {
    boardModeTools,
    buildAgentArgs,
    buildAgentEnv,
    buildPrompt,
    CONTINUE_PROMPT,
    deniedTools,
    FOREGROUND_SUBAGENTS_PROMPT,
    mcpConfig,
    nodeHookCommand,
    parsePermissions,
    protectedBranchesOf,
    protectedBranchHookConfig,
    secretScanOf,
    sessionSettings,
    uploadScript,
    withRunBin,
} from "../src/session.ts";
import {
    auditJobFixture,
    discoveryJobFixture,
    jobFixture,
    SECRET,
    setupJobFixture,
} from "./fixtures.ts";

const UPLOAD_GH_OR_WEB = /upload|gh |Web/;
const INPUT_ARGS = [
    "-p",
    "--input-format",
    "stream-json",
    "--replay-user-messages",
];
const RESUME_ARGS = INPUT_ARGS.length + 2;
const SKIP_FLAG = "--dangerously-skip-permissions";
const SETTINGS = "/r/settings.json";
const HOME = "/home/me/.agent-board-runner";
const FILES = { settingsPath: SETTINGS, runnerHome: HOME };
const READ_DENIALS = [
    "Read(//home/me/.agent-board-runner/runners/**)",
    "Read(//home/me/.agent-board-runner/runs/**)",
    "Read(//home/me/.agent-board-runner/logs/**)",
    "Read(~/.ssh/**)",
    "Read(//home/me/.agent-board-runner/config.json)",
];
const BOARD_MODE_TOOLS = [
    "mcp__kanban",
    "Bash(agent-board-upload:*)",
    "Bash(git add:*)",
    "Bash(git commit:*)",
    "Bash(git push)",
    "Bash(git push origin feat/search-cards)",
    "Bash(git push -u origin feat/search-cards)",
    "Bash(gh run view:*)",
    "Bash(gh run list:*)",
    "Bash(gh pr checks:*)",
    "Bash(git pull --ff-only)",
    "Bash(git fetch origin)",
    "Bash(git fetch origin main)",
    "Bash(git merge --no-edit origin/main)",
    "Bash(git merge --abort)",
];
const NOT_A_RULE = 3;
const DENIAL_WINDOW = 4;

describe("agent session", () => {
    const job = jobFixture();

    it("prompts with the command, the slug and the card only", () => {
        expect(buildPrompt(job)).toBe(
            "/analyze search-cards --board agent-board-demo--sample-app__search-cards"
        );
    });

    it("resumes the session with the continuation prompt and the same turn limit", () => {
        const resumed = jobFixture({
            resume: { sessionId: "9f1c2d3e-aaaa", worktreeId: "run1" },
        });
        expect(buildPrompt(resumed)).toBe(CONTINUE_PROMPT);
        const args = buildAgentArgs(
            resumed,
            "/r/mcp.json",
            { mode: "acceptEdits", allow: [] },
            FILES
        );
        expect(args.slice(0, RESUME_ARGS)).toEqual([
            ...INPUT_ARGS,
            "--resume",
            "9f1c2d3e-aaaa",
        ]);
        expect(args).not.toContain(CONTINUE_PROMPT);
        expect(args).toEqual(expect.arrayContaining(["--max-turns", "200"]));
    });

    it("leaves the arguments alone without a resume", () => {
        for (const resume of [undefined, null]) {
            const args = buildAgentArgs(
                jobFixture({ resume }),
                "/r/mcp.json",
                { mode: "acceptEdits", allow: [] },
                FILES
            );
            expect(args).not.toContain("--resume");
            expect(args).not.toContain(buildPrompt(job));
        }
    });

    it("adds the cycle to the prompt only for a run inside one", () => {
        expect(buildPrompt(jobFixture({ cycleId: "Xc81" }))).toBe(
            "/analyze search-cards --board agent-board-demo--sample-app__search-cards --cycle Xc81"
        );
    });

    it("runs claude with the column's model, effort and turn limit, accepting edits by default", () => {
        const args = buildAgentArgs(
            job,
            "/r/mcp.json",
            {
                mode: "acceptEdits",
                allow: ["Bash(pnpm test:*)", "Bash(git status)"],
            },
            FILES
        );
        expect(args.slice(0, INPUT_ARGS.length)).toEqual(INPUT_ARGS);
        expect(args).toEqual(
            expect.arrayContaining([
                "--model",
                "opus",
                "--effort",
                "high",
                "--max-turns",
                "200",
            ])
        );
        const joined = args.join(" ");
        expect(joined).toContain("--output-format stream-json --verbose");
        expect(joined).toContain("--mcp-config /r/mcp.json");
        expect(args[args.indexOf("--append-system-prompt") + 1]).toBe(
            FOREGROUND_SUBAGENTS_PROMPT
        );
        expect(joined).toContain("--permission-mode acceptEdits");
        expect(args.slice(args.indexOf("--allowedTools"))).toEqual([
            "--allowedTools",
            ...BOARD_MODE_TOOLS,
            "Bash(pnpm test:*)",
            "Bash(git status)",
        ]);
        expect(args).not.toContain(SKIP_FLAG);
        expect(args).not.toContain("bypassPermissions");
    });

    it("allows reading CI with gh in a stage and never gh api, nor in a discovery", () => {
        const tools = boardModeTools(jobFixture());

        expect(tools).toEqual(
            expect.arrayContaining([
                "Bash(gh run view:*)",
                "Bash(gh run list:*)",
                "Bash(gh pr checks:*)",
            ])
        );
        expect(tools.some((tool) => tool.startsWith("Bash(gh api"))).toBe(
            false
        );
        expect(
            boardModeTools(discoveryJobFixture()).some((tool) =>
                tool.includes("gh ")
            )
        ).toBe(false);
    });

    it("allows merging only the job's own base branch into the card's", () => {
        const tools = boardModeTools(
            jobFixture({
                repository: {
                    owner: "agent-board-demo",
                    name: "sample-app",
                    baseBranch: "develop",
                },
            })
        );

        expect(tools).toContain("Bash(git fetch origin develop)");
        expect(tools).toContain("Bash(git merge --no-edit origin/develop)");
        expect(tools).not.toContain("Bash(git merge --no-edit origin/main)");
        expect(tools.some((tool) => tool.startsWith("Bash(git merge:"))).toBe(
            false
        );
    });

    it("allows the kanban tools and the card branch's commit and push even with no allow list", () => {
        const args = buildAgentArgs(
            job,
            "/r/mcp.json",
            {
                mode: "acceptEdits",
                allow: [],
            },
            FILES
        );
        expect(args.slice(args.indexOf("--allowedTools"))).toEqual([
            "--allowedTools",
            ...BOARD_MODE_TOOLS,
        ]);
    });

    it("does not repeat a rule the repository already allows", () => {
        const args = buildAgentArgs(
            job,
            "/r/mcp.json",
            {
                mode: "acceptEdits",
                allow: ["Bash(git add:*)", "mcp__kanban"],
            },
            FILES
        );
        expect(args.filter((arg) => arg === "mcp__kanban")).toHaveLength(1);
        expect(args.filter((arg) => arg === "Bash(git add:*)")).toHaveLength(1);
    });

    it("skips permission checks only when asked by name", () => {
        const args = buildAgentArgs(
            job,
            "/r/mcp.json",
            { mode: "skip" },
            FILES
        );
        expect(args.at(-1)).toBe(SKIP_FLAG);
        expect(args).not.toContain("--permission-mode");
    });

    it("gives the agent the run token and strips the runner token", () => {
        const env = buildAgentEnv(
            {
                PATH: "/bin",
                AGENT_BOARD_RUNNER_TOKEN: "kbl_x_y",
                SOMETHING: `kbl_runnerA_${SECRET}`,
            },
            job,
            "http://localhost:3002"
        );
        expect(env.PATH).toBe("/bin");
        expect(env.KANBAN_RUN_TOKEN).toBe(job.runToken);
        expect(env.KANBAN_API_URL).toBe("http://localhost:3002");
        expect(env.KANBAN_CARD_ID).toBe(job.cardId);
        expect(env.CLAUDE_CODE_PRINT_BG_WAIT_CEILING_MS).toBe("0");
        expect(
            Object.values(env).some((value) => value?.startsWith("kbl_"))
        ).toBe(false);
    });

    it("pins push.default to simple for the session, after the git config already set", () => {
        const fresh = buildAgentEnv({ PATH: "/bin" }, job, "http://x");
        expect(fresh).toMatchObject({
            GIT_CONFIG_COUNT: "1",
            GIT_CONFIG_KEY_0: "push.default",
            GIT_CONFIG_VALUE_0: "simple",
        });

        const existing = buildAgentEnv(
            {
                GIT_CONFIG_COUNT: "1",
                GIT_CONFIG_KEY_0: "core.editor",
                GIT_CONFIG_VALUE_0: "vim",
            },
            job,
            "http://x"
        );
        expect(existing).toMatchObject({
            GIT_CONFIG_COUNT: "2",
            GIT_CONFIG_KEY_0: "core.editor",
            GIT_CONFIG_KEY_1: "push.default",
            GIT_CONFIG_VALUE_1: "simple",
        });
    });

    it("points the MCP server at /mcp with the run token", () => {
        expect(mcpConfig("http://localhost:3002/", "kbr_x")).toEqual({
            mcpServers: {
                kanban: {
                    type: "http",
                    url: "http://localhost:3002/mcp",
                    headers: { Authorization: "Bearer kbr_x" },
                },
            },
        });
    });

    it("reads the allow list and skips what is not text", () => {
        expect(
            parsePermissions(
                JSON.stringify({
                    permissions: { allow: ["Bash(pnpm check)", NOT_A_RULE] },
                })
            ).allow
        ).toEqual(["Bash(pnpm check)"]);
    });

    it("drops allow rules that would reach claude as a flag", () => {
        const { allow } = parsePermissions(
            JSON.stringify({
                permissions: {
                    allow: [
                        SKIP_FLAG,
                        "--permission-mode=bypassPermissions",
                        "-p",
                        "Bash(git status)",
                    ],
                },
            })
        );
        expect(allow).toEqual(["Bash(git status)"]);
        const args = buildAgentArgs(
            job,
            "/r/mcp.json",
            {
                mode: "acceptEdits",
                allow,
            },
            FILES
        );
        expect(args.slice(args.indexOf("--allowedTools"))).toEqual([
            "--allowedTools",
            ...BOARD_MODE_TOOLS,
            "Bash(git status)",
        ]);
        expect(args).not.toContain(SKIP_FLAG);
    });

    it("refuses a job whose fields could reach git or a shell as something else", () => {
        expect(isSafeJob(job)).toBe(true);
        for (const bad of [
            { branch: "--upload-pack=evil" },
            { branch: "feat/../main" },
            { slug: "a b" },
            { command: "/analyze; rm -rf /" },
            {
                repository: {
                    owner: "o/../x",
                    name: "n",
                    baseBranch: "main",
                },
            },
            { runToken: "kbl_runnerA_x" },
        ]) {
            expect(isSafeJob(jobFixture(bad))).toBe(false);
        }
    });
});

describe("parseArgs", () => {
    const env = { HOME: "/home/me" };

    it("registers with the code, the API and a name", () => {
        expect(
            parseArgs(
                [
                    "register",
                    "KQ7M-4XPD",
                    "--api",
                    "http://x",
                    "--name",
                    "mac",
                    "--home",
                    "h",
                ],
                env,
                "/w"
            )
        ).toEqual({
            command: "register",
            home: "/w/h",
            code: "KQ7M-4XPD",
            apiUrl: "http://x",
            name: "mac",
        });
    });

    it("starts with acceptEdits, claude and a 30 s poll by default", () => {
        expect(parseArgs(["start", "--home", "h"], env, "/w")).toMatchObject({
            command: "start",
            home: "/w/h",
            pollIntervalMs: 30_000,
            repoBase: "https://github.com",
            keepWorktrees: false,
            agent: { command: "claude", args: [] },
            permissions: { mode: "acceptEdits" },
        });
    });

    it("waits for 5 GiB free by default, takes another minimum and refuses a negative one", () => {
        const GIB = 1_073_741_824;
        const DEFAULT_MIN_GIB = 5;
        expect(parseArgs(["start"], env, "/w")).toMatchObject({
            minFreeDiskBytes: DEFAULT_MIN_GIB * GIB,
        });
        expect(
            parseArgs(["start", "--min-free-disk", "0"], env, "/w")
        ).toMatchObject({ minFreeDiskBytes: 0 });
        expect(
            parseArgs(["start", "--min-free-disk", "-1"], env, "/w")
        ).toEqual({
            command: "error",
            message: "--min-free-disk precisa ser um número de GiB >= 0",
        });
    });

    it("turns permission checks off only with the explicit flag", () => {
        expect(parseArgs(["start", SKIP_FLAG], env, "/w")).toMatchObject({
            permissions: { mode: "skip" },
        });
        expect(
            parseArgs(
                ["start", "--permission-mode", "bypassPermissions"],
                env,
                "/w"
            ).command
        ).toBe("error");
    });

    it("accepts --agent-command only against a file:// repository base", () => {
        expect(
            parseArgs(["start", "--agent-command", "node stub.mjs"], env, "/w")
        ).toEqual({
            command: "error",
            message: "--agent-command só é aceito com --repo-base file://…",
        });
        expect(
            parseArgs(
                [
                    "start",
                    "--agent-command",
                    "node stub.mjs",
                    "--repo-base",
                    "https://github.com",
                ],
                env,
                "/w"
            ).command
        ).toBe("error");
        expect(
            parseArgs(
                [
                    "start",
                    "--agent-command",
                    "node stub.mjs",
                    "--repo-base",
                    "file:///tmp/r",
                ],
                env,
                "/w"
            )
        ).toMatchObject({ agent: { command: "node", args: ["stub.mjs"] } });
    });

    it("refuses an unknown command", () => {
        expect(parseArgs(["deploy"], env, "/w").command).toBe("error");
    });
});

describe("discovery session", () => {
    const job = discoveryJobFixture();

    it("prompts with the command and the discovery, with no slug", () => {
        expect(buildPrompt(job)).toBe("/spec --board d1");
        expect(buildPrompt(discoveryJobFixture({ cycleId: "Xc81" }))).toBe(
            "/spec --board d1 --cycle Xc81"
        );
    });

    it("allows the kanban tools and the web search it asked for, with no commit or push of any branch", () => {
        expect(boardModeTools(job)).toEqual([
            "mcp__kanban",
            "WebSearch",
            "WebFetch",
        ]);
        expect(
            boardModeTools(
                discoveryJobFixture({ discovery: { webSearch: false } })
            )
        ).toEqual(["mcp__kanban"]);
        const args = buildAgentArgs(
            job,
            "/r/mcp.json",
            {
                mode: "acceptEdits",
                allow: ["Bash(pnpm test:*)"],
            },
            FILES
        );
        expect(args.slice(args.indexOf("--allowedTools"))).toEqual([
            "--allowedTools",
            "mcp__kanban",
            "WebSearch",
            "WebFetch",
            "Bash(pnpm test:*)",
        ]);
    });

    it("denies git commit and push, and lets the web through only when the discovery searches it", () => {
        expect(deniedTools(job, HOME)).toEqual([
            ...READ_DENIALS,
            "Bash(git commit:*)",
            "Bash(git push:*)",
        ]);
        expect(
            deniedTools(
                discoveryJobFixture({ discovery: { webSearch: false } }),
                HOME
            )
        ).toEqual([
            ...READ_DENIALS,
            "Bash(git commit:*)",
            "Bash(git push:*)",
            "WebSearch",
            "WebFetch",
        ]);
        expect(deniedTools(jobFixture(), HOME)).toEqual(READ_DENIALS);
    });

    it("puts --disallowedTools before the next flag, so it does not swallow it, and before --allowedTools", () => {
        const args = buildAgentArgs(
            job,
            "/r/mcp.json",
            {
                mode: "acceptEdits",
                allow: [],
            },
            FILES
        );
        const denied = args.indexOf("--disallowedTools");

        expect(
            args.slice(denied, denied + DENIAL_WINDOW + READ_DENIALS.length)
        ).toEqual([
            "--disallowedTools",
            ...READ_DENIALS,
            "Bash(git commit:*)",
            "Bash(git push:*)",
            "--permission-mode",
        ]);
        expect(denied).toBeLessThan(args.indexOf("--allowedTools"));
    });

    it("keeps the denial when the person skipped the permission checks", () => {
        const args = buildAgentArgs(
            job,
            "/r/mcp.json",
            { mode: "skip" },
            FILES
        );

        expect(args.slice(-DENIAL_WINDOW - READ_DENIALS.length)).toEqual([
            "--disallowedTools",
            ...READ_DENIALS,
            "Bash(git commit:*)",
            "Bash(git push:*)",
            SKIP_FLAG,
        ]);
    });

    it("denies a card session only the reads of the runner's secrets, in every permission mode", () => {
        const args = buildAgentArgs(
            jobFixture(),
            "/r/mcp.json",
            {
                mode: "skip",
            },
            FILES
        );

        const denied = args.indexOf("--disallowedTools");
        expect(args.slice(denied + 1, -1)).toEqual(READ_DENIALS);
        expect(args.at(-1)).toBe(SKIP_FLAG);
    });

    it("reads the deny list and drops what would reach claude as a flag", () => {
        const { deny } = parsePermissions(
            JSON.stringify({
                permissions: {
                    deny: [
                        "Bash(cat .env)",
                        NOT_A_RULE,
                        null,
                        SKIP_FLAG,
                        "--permission-mode=bypassPermissions",
                        "-p",
                        "Read(./.env)",
                    ],
                },
            })
        );
        expect(deny).toEqual(["Bash(cat .env)", "Read(./.env)"]);
    });

    it("reads no rules from invalid JSON or a deny that is not an array", () => {
        const none = { allow: [], deny: [] };
        expect(parsePermissions("{not json")).toEqual(none);
        expect(parsePermissions("null")).toEqual(none);
        expect(
            parsePermissions(
                JSON.stringify({ permissions: { deny: "Bash(cat .env)" } })
            )
        ).toEqual(none);
    });

    it("adds the config note to the system prompt only when there is one", () => {
        const promptOf = (files: typeof FILES & { configNote?: string }) => {
            const args = buildAgentArgs(
                jobFixture(),
                "/r/mcp.json",
                { mode: "skip" },
                files
            );
            return args[args.indexOf("--append-system-prompt") + 1];
        };
        const plain = promptOf(FILES);

        expect(promptOf({ ...FILES, configNote: "nota" })).toBe(
            `${plain} nota`
        );
    });

    it("passes the repository's deny rules before the next flag in acceptEdits", () => {
        const deny = ["Bash(cat .env)", "Read(./.env)"];
        const args = buildAgentArgs(
            jobFixture(),
            "/r/mcp.json",
            { mode: "acceptEdits", allow: ["Bash(pnpm check)"], deny },
            FILES
        );
        const at = args.indexOf("--disallowedTools");
        const next = args.indexOf("--permission-mode");
        expect(args.slice(at + 1, next)).toEqual([...READ_DENIALS, ...deny]);
        expect(args.indexOf("--settings")).toBeLessThan(at);
    });

    it("passes the repository's deny rules with --dangerously-skip-permissions", () => {
        const deny = ["Bash(cat .env)"];
        const args = buildAgentArgs(
            jobFixture(),
            "/r/mcp.json",
            { mode: "skip", deny },
            FILES
        );
        expect(args.slice(-2)).toEqual([...deny.slice(-1), SKIP_FLAG]);
        expect(args.at(-2)).toBe("Bash(cat .env)");
    });

    it("joins the runner's discovery denial and the repository's without repeating", () => {
        const args = buildAgentArgs(
            discoveryJobFixture(),
            "/r/mcp.json",
            {
                mode: "skip",
                deny: ["Bash(git push:*)", "Bash(cat .env)"],
            },
            FILES
        );
        const denied = args.slice(args.indexOf("--disallowedTools") + 1, -1);
        expect(
            denied.filter((rule) => rule === "Bash(git push:*)")
        ).toHaveLength(1);
        expect(denied.at(-1)).toBe("Bash(cat .env)");
    });

    it("removes a denied rule from the allow list, board mode rules included", () => {
        const args = buildAgentArgs(
            jobFixture(),
            "/r/mcp.json",
            {
                mode: "acceptEdits",
                allow: ["Bash(cat .env)", "Bash(pnpm check)"],
                deny: ["Bash(cat .env)", "Bash(git push)"],
            },
            FILES
        );
        const allowed = args.slice(args.indexOf("--allowedTools") + 1);
        expect(allowed).not.toContain("Bash(cat .env)");
        expect(allowed).not.toContain("Bash(git push)");
        expect(allowed).toContain("Bash(pnpm check)");
        expect(args).toContain("Bash(cat .env)");
    });

    it("accepts an empty slug only in a discovery", () => {
        expect(isSafeJob(job)).toBe(true);
        expect(isSafeJob(jobFixture({ slug: "" }))).toBe(false);
        expect(isSafeJob(discoveryJobFixture({ slug: "search-cards" }))).toBe(
            false
        );
        expect(isSafeJob(discoveryJobFixture({ kind: "other" as never }))).toBe(
            false
        );
    });
});

describe("audit session", () => {
    const job = auditJobFixture();
    const BRANCH = "specs/backlog-audit-2026-12-07-a1";

    it("prompts for the whole backlog, with the audit as the board target", () => {
        expect(buildPrompt(job)).toBe("/spec --sync --board a1");
    });

    it("lets it commit and push only its own branch, with no web, upload or gh", () => {
        const tools = boardModeTools(job);

        expect(tools).toEqual(
            expect.arrayContaining([
                "mcp__kanban",
                "Bash(git add:*)",
                "Bash(git mv:*)",
                "Bash(git commit:*)",
                "Bash(git push)",
                `Bash(git push origin ${BRANCH})`,
                `Bash(git push -u origin ${BRANCH})`,
                "Bash(git merge --no-edit origin/main)",
            ])
        );
        expect(tools).not.toContain("Bash(git push:*)");
        expect(tools.some((tool) => UPLOAD_GH_OR_WEB.test(tool))).toBe(false);
    });

    it("denies the web but not commit or push", () => {
        expect(deniedTools(job, HOME)).toEqual([
            ...READ_DENIALS,
            "WebSearch",
            "WebFetch",
        ]);
    });

    it("accepts an empty slug and sends the hook the audit kind", () => {
        expect(isSafeJob(job)).toBe(true);
        expect(isSafeJob(auditJobFixture({ slug: "x" }))).toBe(false);
        expect(
            protectedBranchHookConfig(job, "http://x", null, null).kind
        ).toBe("audit");
    });
});

describe("setup session", () => {
    const job = setupJobFixture();

    it("prompts the adaptation command with the setup as the board target", () => {
        expect(buildPrompt(job)).toBe(
            "/adapt-pipeline --board agent-board-demo--sample-app"
        );
    });

    it("lets it push only the setup branch and denies the web", () => {
        const tools = boardModeTools(job);

        expect(tools).toEqual(
            expect.arrayContaining([
                "mcp__kanban",
                "Bash(git commit:*)",
                "Bash(git push origin chore/agent-board-setup)",
            ])
        );
        expect(tools).not.toContain("Bash(git push:*)");
        expect(deniedTools(job, HOME)).toEqual([
            ...READ_DENIALS,
            "WebSearch",
            "WebFetch",
        ]);
    });

    it("accepts the empty board id of a setup, and only on a setup", () => {
        expect(isSafeJob(job)).toBe(true);
        expect(isSafeJob(setupJobFixture({ boardId: "b1" }))).toBe(false);
        expect(isSafeJob(jobFixture({ boardId: "" }))).toBe(false);
    });
});

describe("protected branch hook", () => {
    const job = jobFixture();

    it("passes the session's settings in both permission modes, before the flags that take every argument", () => {
        for (const permissions of [
            { mode: "acceptEdits" as const, allow: ["Bash(git push:*)"] },
            { mode: "skip" as const },
        ]) {
            for (const session of [job, discoveryJobFixture()]) {
                const args = buildAgentArgs(
                    session,
                    "/r/mcp.json",
                    permissions,
                    FILES
                );
                const settings = args.indexOf("--settings");

                expect(args[settings + 1]).toBe(SETTINGS);
                for (const greedy of ["--disallowedTools", "--allowedTools"]) {
                    const at = args.indexOf(greedy);
                    if (at !== -1) {
                        expect(settings).toBeLessThan(at);
                    }
                }
            }
        }
    });

    it("keeps the settings before the denial when the repository has deny rules, in both modes and both kinds of job", () => {
        const deny = ["Bash(cat .env)", "Read(./.env)"];
        for (const permissions of [
            { mode: "acceptEdits" as const, allow: ["Bash(ls)"], deny },
            { mode: "skip" as const, deny },
        ]) {
            for (const session of [job, discoveryJobFixture()]) {
                const args = buildAgentArgs(
                    session,
                    "/r/mcp.json",
                    permissions,
                    FILES
                );
                const settings = args.indexOf("--settings");
                const denial = args.indexOf("--disallowedTools");

                expect(args[settings + 1]).toBe(SETTINGS);
                expect(settings).toBeLessThan(denial);
                expect(args).toEqual(
                    expect.arrayContaining(["--disallowedTools", ...deny])
                );
                if (permissions.mode === "acceptEdits") {
                    expect(denial).toBeLessThan(args.indexOf("--allowedTools"));
                }
            }
        }
    });

    it("lists the home reads and the repository's deny rules between --disallowedTools and the skip flag", () => {
        const deny = ["Bash(cat .env)", "Read(./.env)"];
        const args = buildAgentArgs(
            jobFixture(),
            "/r/mcp.json",
            { mode: "skip", deny },
            FILES
        );

        expect(args.slice(args.indexOf("--disallowedTools"))).toEqual([
            "--disallowedTools",
            ...READ_DENIALS,
            ...deny,
            SKIP_FLAG,
        ]);
    });

    it("runs the same hook before complete_stage only on a run that checks the push", () => {
        const matchers = (checks: boolean) =>
            (
                sessionSettings("hook", null, checks) as {
                    hooks: { PreToolUse: { matcher: string }[] };
                }
            ).hooks.PreToolUse.map((entry) => entry.matcher);

        expect(matchers(false)).toEqual(["Bash"]);
        expect(matchers(true)).toEqual(["Bash", "mcp__kanban__complete_stage"]);
    });

    it("runs the hook before every Bash call and turns hooks back on", () => {
        expect(sessionSettings("node hook.ts cfg.json", null, false)).toEqual({
            disableAllHooks: false,
            hooks: {
                PreToolUse: [
                    {
                        matcher: "Bash",
                        hooks: [
                            {
                                type: "command",
                                command: "node hook.ts cfg.json",
                                timeout: 60,
                            },
                        ],
                    },
                ],
            },
        });
    });

    it("adds the verification hook only when the stage has one, blocking on failure", () => {
        const settings = sessionSettings("node hook.ts cfg.json", null, true, {
            command: "node gate.ts gate.json",
            timeoutSeconds: 720,
        });

        expect(settings).toMatchObject({
            hooks: {
                PreToolUse: [
                    { matcher: "Bash" },
                    {
                        matcher: "mcp__kanban__complete_stage",
                        hooks: [
                            {
                                type: "command",
                                command: "node gate.ts gate.json",
                                timeout: 720,
                                onFailure: "block",
                            },
                        ],
                    },
                ],
            },
        });
    });

    it("quotes every path of the hook command", () => {
        expect(
            nodeHookCommand(
                "/opt/my node/bin/node",
                "/home/a b/src/protected-branch-hook.ts",
                "/home/a b/runs/run1/protected-branch.json"
            )
        ).toBe(
            "'/opt/my node/bin/node' --experimental-strip-types --disable-warning=ExperimentalWarning '/home/a b/src/protected-branch-hook.ts' '/home/a b/runs/run1/protected-branch.json'"
        );
    });

    it("uses the board's list, and the base branch when the API does not send one", () => {
        expect(protectedBranchesOf(job)).toEqual([
            "main",
            "master",
            "production",
            "production-backup",
        ]);
        expect(
            protectedBranchesOf(
                jobFixture({ protectedBranches: undefined as never })
            )
        ).toEqual(["main"]);
        expect(
            protectedBranchesOf(jobFixture({ protectedBranches: [] }))
        ).toEqual(["main"]);
    });

    it("protects the work base too", () => {
        expect(
            protectedBranchesOf({
                ...job,
                repository: { ...job.repository, workBase: "cycle/x" },
            })
        ).toContain("cycle/x");
    });

    it("tells the hook the card, its branch and the run token", () => {
        expect(
            protectedBranchHookConfig(job, "http://localhost:3002", null, null)
        ).toEqual({
            protectedBranches: [
                "main",
                "master",
                "production",
                "production-backup",
            ],
            cardBranch: "feat/search-cards",
            kind: "card",
            apiUrl: "http://localhost:3002",
            runToken: job.runToken,
            cardId: job.cardId,
            stageKey: "analyze",
            secretScan: null,
            unpushedWork: null,
        });
        expect(
            protectedBranchHookConfig(
                discoveryJobFixture(),
                "http://x",
                null,
                null
            ).kind
        ).toBe("discovery");
    });

    it("hands the hook the Gitleaks to run, or nothing when there is none", () => {
        expect(
            protectedBranchHookConfig(
                job,
                "http://x",
                {
                    gitleaks: "/usr/bin/gitleaks",
                    gitCommonDir: "/work/repo/.git",
                },
                null
            ).secretScan
        ).toEqual({
            gitleaks: "/usr/bin/gitleaks",
            gitCommonDir: "/work/repo/.git",
        });
        expect(
            protectedBranchHookConfig(job, "http://x", null, null).secretScan
        ).toBeNull();
    });

    it("scans by default when the job does not carry the switch", () => {
        expect(
            secretScanOf(jobFixture({ secretScan: undefined as never }))
        ).toEqual({
            enabled: true,
        });
        expect(
            secretScanOf(jobFixture({ secretScan: { enabled: false } }))
        ).toEqual({ enabled: false });
    });
});

describe("agent-board-upload", () => {
    const script = uploadScript(
        "https://api.example.test/",
        "kbr_abc'def",
        "test"
    );

    it("writes the board address, the run token and the stage into the script", () => {
        expect(script.startsWith("#!/bin/sh\n")).toBe(true);
        expect(script).toContain("'https://api.example.test/agent/artifacts'");
        expect(script).toContain("'Authorization: Bearer kbr_abc'\\''def'");
        expect(script).toContain("--form-string 'stage=test'");
        expect(script).not.toContain("KANBAN_API_URL");
        expect(script).not.toContain("KANBAN_RUN_TOKEN");
    });

    it("puts the run's bin folder first on the PATH", () => {
        expect(withRunBin({ PATH: "/usr/bin" }, "/r/bin").PATH).toBe(
            `/r/bin${path.delimiter}/usr/bin`
        );
        expect(withRunBin({}, "/r/bin").PATH).toBe("/r/bin");
    });
});
