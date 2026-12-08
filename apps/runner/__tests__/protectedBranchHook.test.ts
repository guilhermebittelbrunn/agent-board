import { execFileSync, spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
    type HookConfig,
    type HookDeps,
    handleHookInput,
} from "../src/protected-branch-hook.ts";
import type { ScanResult, ScanScope, ScanTarget } from "../src/secret-scan.ts";

const TOKEN = "kbr_run1_secret";
const config: HookConfig = {
    protectedBranches: ["main", "master", "production", "production-backup"],
    cardBranch: "feat/search-cards",
    kind: "card",
    apiUrl: "http://localhost:3002/",
    runToken: TOKEN,
    cardId: "agent-board-demo--sample-app__search-cards",
    stageKey: "develop",
    secretScan: null,
};

const input = (command: string) =>
    JSON.stringify({
        hook_event_name: "PreToolUse",
        tool_name: "Bash",
        cwd: "/work/repo",
        tool_input: { command },
    });

function deps(
    head: string | null = "feat/search-cards",
    result: ScanResult = { status: "clean" }
) {
    const fetchMock = vi.fn(async () => new Response("{}"));
    const headOf = vi.fn((_dir: string) => head);
    const scan = vi.fn(
        async (_target: ScanTarget, _scope: ScanScope) => result
    );
    return {
        fetchMock,
        headOf,
        scan,
        deps: {
            fetch: fetchMock as unknown as typeof fetch,
            headOf,
            scan,
        } as HookDeps,
    };
}

describe("handleHookInput", () => {
    it("refuses with the deny JSON and a reason that names the card's branch", async () => {
        const { deps: hookDeps } = deps();

        const output = await handleHookInput(
            input("git push origin HEAD:main"),
            config,
            hookDeps
        );

        expect(JSON.parse(output)).toEqual({
            hookSpecificOutput: {
                hookEventName: "PreToolUse",
                permissionDecision: "deny",
                permissionDecisionReason:
                    "O agent-board recusou este envio: o destino `main` é uma branch protegida neste board. Envie só a branch do card, `feat/search-cards`.",
            },
        });
    });

    it("posts the refusal to the card with the run token, without the command", async () => {
        const { deps: hookDeps, fetchMock } = deps();
        const command =
            "git push https://x:ghp_secret@github.com/o/r.git HEAD:main";

        await handleHookInput(input(command), config, hookDeps);

        expect(fetchMock).toHaveBeenCalledTimes(1);
        const [url, init] = fetchMock.mock.calls[0] as unknown as [
            string,
            RequestInit,
        ];
        expect(url).toBe("http://localhost:3002/agent/tools/post_update");
        expect(init.method).toBe("POST");
        expect(init.headers).toMatchObject({
            Authorization: `Bearer ${TOKEN}`,
        });
        const body = JSON.parse(String(init.body));
        expect(body).toEqual({
            cardId: config.cardId,
            stage: "develop",
            markdown:
                "O runner recusou uma tentativa de envio para `main` (branch protegida). O agente recebeu o motivo e pode seguir na branch do card.",
        });
        expect(String(init.body)).not.toContain("ghp_secret");
        expect(init.signal).toBeInstanceOf(AbortSignal);
    });

    it.each(["discovery", "audit"] as const)(
        "does not post anything in a %s",
        async (kind) => {
            const { deps: hookDeps, fetchMock } = deps();

            const output = await handleHookInput(
                input("git push origin main"),
                { ...config, kind },
                hookDeps
            );

            expect(output).toContain('"permissionDecision":"deny"');
            expect(fetchMock).not.toHaveBeenCalled();
        }
    );

    it("keeps the refusal when the board cannot be reached", async () => {
        const { deps: hookDeps, fetchMock } = deps("main");
        fetchMock.mockRejectedValue(new Error("timeout"));

        const output = await handleHookInput(
            input("git commit -m x"),
            config,
            hookDeps
        );

        expect(JSON.parse(output).hookSpecificOutput.permissionDecision).toBe(
            "deny"
        );
    });

    it("lets a command without git run without reading HEAD", async () => {
        const { deps: hookDeps, fetchMock, headOf } = deps("main");

        expect(
            await handleHookInput(input("pnpm test"), config, hookDeps)
        ).toBe("");
        expect(headOf).not.toHaveBeenCalled();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("lets the card's own push through", async () => {
        const { deps: hookDeps, fetchMock } = deps();

        expect(
            await handleHookInput(
                input("git push -u origin feat/search-cards"),
                config,
                hookDeps
            )
        ).toBe("");
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it("lets the command run when the input is not what it expects", async () => {
        const { deps: hookDeps, fetchMock } = deps("main");

        for (const raw of [
            "not json",
            "{}",
            JSON.stringify({ tool_input: { command: 1 } }),
        ]) {
            expect(await handleHookInput(raw, config, hookDeps)).toBe("");
        }
        expect(fetchMock).not.toHaveBeenCalled();
    });
});
describe("handleHookInput with the secret scan on", () => {
    const scanning: HookConfig = {
        ...config,
        secretScan: {
            gitleaks: "/usr/bin/gitleaks",
            gitCommonDir: "/work/repo/.git",
        },
    };
    const VALUE = "AKIAQYLPMTMJOQRZWXDV";
    const leak: ScanResult = {
        status: "leaks",
        findings: [
            {
                file: "docs/report.md",
                line: 42,
                rule: "aws-access-token",
                commit: null,
                fingerprint: "docs/report.md:aws-access-token:42",
            },
        ],
    };

    it("refuses a commit with a finding and tells the card where, without the value", async () => {
        const { deps: hookDeps, fetchMock, scan } = deps(undefined, leak);

        const output = await handleHookInput(
            input("git add . && git commit -m x"),
            scanning,
            hookDeps
        );

        expect(scan).toHaveBeenCalledWith(
            expect.objectContaining({ kind: "commit" }),
            scanning.secretScan
        );
        const reason =
            JSON.parse(output).hookSpecificOutput.permissionDecisionReason;
        expect(reason).toContain("`docs/report.md:42`");
        expect(reason).toContain("aws-access-token");
        const body = JSON.parse(
            String(
                (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1]
                    .body
            )
        );
        expect(body.markdown).toContain("`docs/report.md:42`");
        expect(JSON.stringify([output, body])).not.toContain(VALUE);
    });

    it("lets the command through and warns the card when the scan fails", async () => {
        const { deps: hookDeps, fetchMock } = deps(undefined, {
            status: "error",
            reason: "o Gitleaks terminou com erro",
        });

        expect(
            await handleHookInput(input("git commit -m x"), scanning, hookDeps)
        ).toBe("");
        const body = JSON.parse(
            String(
                (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[1]
                    .body
            )
        );
        expect(body.markdown).toContain("não conseguiu varrer este commit");
    });

    it("does not scan without a Gitleaks, for a command without git writes, or in a discovery's silence", async () => {
        const off = deps(undefined, leak);
        expect(
            await handleHookInput(input("git commit -m x"), config, off.deps)
        ).toBe("");
        expect(off.scan).not.toHaveBeenCalled();

        const status = deps(undefined, leak);
        expect(
            await handleHookInput(input("git status"), scanning, status.deps)
        ).toBe("");
        expect(status.scan).not.toHaveBeenCalled();

        const discovery = deps(undefined, leak);
        const output = await handleHookInput(
            input("git commit -m x"),
            { ...scanning, kind: "discovery" },
            discovery.deps
        );
        expect(output).toContain('"permissionDecision":"deny"');
        expect(discovery.fetchMock).not.toHaveBeenCalled();
    });

    it("lets a protected branch refusal win before any scan", async () => {
        const { deps: hookDeps, scan } = deps("main", leak);

        const output = await handleHookInput(
            input("git commit -m x"),
            scanning,
            hookDeps
        );

        expect(output).toContain("é protegida neste board");
        expect(scan).not.toHaveBeenCalled();
    });
});

const HOOK_SCRIPT = path.resolve(
    import.meta.dirname,
    "../src/protected-branch-hook.ts"
);

const HTTP_OK = 200;

type Posted = { authorization: string | undefined; body: unknown };
type HookRun = { stdout: string; code: number | null };

describe("protected-branch-hook as a process", () => {
    let root: string;
    let server: Server;
    let configFile: string;
    let baseClone: string;
    let cardClone: string;
    const posted: Posted[] = [];

    function clone(name: string, branch: string): string {
        const dir = path.join(root, name);
        execFileSync("git", ["init", "-q", `--initial-branch=${branch}`, dir]);
        execFileSync(
            "git",
            [
                "-c",
                "user.name=qa",
                "-c",
                "user.email=qa@example.com",
                "commit",
                "-q",
                "--allow-empty",
                "-m",
                "init",
            ],
            { cwd: dir, stdio: "ignore" }
        );
        return dir;
    }

    function runHook(
        command: string,
        cwd: string,
        configPath = configFile
    ): Promise<HookRun> {
        return new Promise((resolve, reject) => {
            const child = spawn(
                process.execPath,
                [
                    "--experimental-strip-types",
                    "--disable-warning=ExperimentalWarning",
                    HOOK_SCRIPT,
                    configPath,
                ],
                { cwd, stdio: ["pipe", "pipe", "ignore"] }
            );
            let stdout = "";
            child.stdout.setEncoding("utf8");
            child.stdout.on("data", (chunk: string) => {
                stdout += chunk;
            });
            child.on("error", reject);
            child.on("close", (code) => resolve({ stdout, code }));
            child.stdin.end(
                JSON.stringify({
                    hook_event_name: "PreToolUse",
                    tool_name: "Bash",
                    cwd,
                    tool_input: { command },
                })
            );
        });
    }

    const decisionOf = (run: HookRun) =>
        JSON.parse(run.stdout).hookSpecificOutput.permissionDecision;

    beforeAll(async () => {
        root = mkdtempSync(path.join(os.tmpdir(), "runner-hook-"));
        baseClone = clone("base", "main");
        cardClone = clone("card", "feat/search-cards");
        server = createServer((req, res) => {
            let body = "";
            req.on("data", (chunk) => {
                body += chunk;
            });
            req.on("end", () => {
                posted.push({
                    authorization: req.headers.authorization,
                    body: JSON.parse(body),
                });
                res.writeHead(HTTP_OK, { "Content-Type": "application/json" });
                res.end('{"data":{}}');
            });
        });
        await new Promise<void>((resolve) =>
            server.listen(0, "127.0.0.1", resolve)
        );
        const { port } = server.address() as AddressInfo;
        configFile = path.join(root, "protected-branch.json");
        writeFileSync(
            configFile,
            JSON.stringify({ ...config, apiUrl: `http://127.0.0.1:${port}` })
        );
    });

    afterAll(async () => {
        await new Promise<void>((resolve) => server.close(() => resolve()));
        rmSync(root, { recursive: true, force: true });
    });

    it("prints the deny JSON whole, exits 0 and posts the note to the card", async () => {
        posted.length = 0;

        const run = await runHook("git push origin HEAD:main", cardClone);

        expect(run.code).toBe(0);
        expect(JSON.parse(run.stdout).hookSpecificOutput).toEqual({
            hookEventName: "PreToolUse",
            permissionDecision: "deny",
            permissionDecisionReason:
                "O agent-board recusou este envio: o destino `main` é uma branch protegida neste board. Envie só a branch do card, `feat/search-cards`.",
        });
        expect(posted).toEqual([
            {
                authorization: `Bearer ${TOKEN}`,
                body: {
                    cardId: config.cardId,
                    stage: "develop",
                    markdown:
                        "O runner recusou uma tentativa de envio para `main` (branch protegida). O agente recebeu o motivo e pode seguir na branch do card.",
                },
            },
        ]);
    });

    it("refuses a commit by the real HEAD of the repository", async () => {
        expect(decisionOf(await runHook("git commit -m x", baseClone))).toBe(
            "deny"
        );
        expect(await runHook("git commit -m x", cardClone)).toEqual({
            stdout: "",
            code: 0,
        });
    });

    it("refuses git hidden in backticks, braces, another case or after a cd", async () => {
        for (const command of [
            "echo `git push origin main`",
            "{ git push origin main; }",
            "GIT push origin main",
            `cd ${baseClone} && git push`,
        ]) {
            const run = await runHook(command, cardClone);
            expect(run.code).toBe(0);
            expect(decisionOf(run)).toBe("deny");
        }
    });

    it("keeps a forced push destination that is not a branch name out of the card", async () => {
        posted.length = 0;

        const run = await runHook("git push --force origin 'x;y'", cardClone);

        expect(decisionOf(run)).toBe("deny");
        expect(posted).toHaveLength(1);
        expect(JSON.stringify(posted[0]?.body)).not.toContain("x;y");
        expect((posted[0]?.body as { markdown: string }).markdown).toBe(
            "O runner recusou uma tentativa de envio forçado. O agente recebeu o motivo e pode seguir na branch do card."
        );
    });

    it("lets the command run with no output when nothing is refused", async () => {
        posted.length = 0;

        expect(await runHook("pnpm test", baseClone)).toEqual({
            stdout: "",
            code: 0,
        });
        expect(
            await runHook("git push -u origin feat/search-cards", cardClone)
        ).toEqual({ stdout: "", code: 0 });
        expect(posted).toEqual([]);
    });

    it("lets the command run when the config cannot be read", async () => {
        expect(
            await runHook(
                "git push origin main",
                cardClone,
                path.join(root, "missing.json")
            )
        ).toEqual({ stdout: "", code: 0 });
    });
});
