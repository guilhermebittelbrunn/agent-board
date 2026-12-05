import { execFileSync, spawn } from "node:child_process";
import {
    chmodSync,
    existsSync,
    mkdirSync,
    mkdtempSync,
    rmSync,
    writeFileSync,
} from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const HOOK_SCRIPT = path.resolve(
    import.meta.dirname,
    "../src/protected-branch-hook.ts"
);
const FAKE_GITLEAKS = path.resolve(import.meta.dirname, "fakeGitleaks.mjs");
const MARKER = "LEAKMARKER";
const HTTP_OK = 200;
const EXECUTABLE = 0o755;

type HookRun = { stdout: string; code: number | null };

describe("the secret scan in the hook process, with git and a stand-in for Gitleaks", () => {
    let root: string;
    let server: Server;
    let configFile: string;
    let repo: string;
    let remote: string;
    const posted: { markdown: string }[] = [];

    const git = (...args: string[]) =>
        execFileSync(
            "git",
            ["-c", "user.name=qa", "-c", "user.email=qa@example.com", ...args],
            { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }
        );

    function runHook(command: string): Promise<HookRun> {
        return new Promise((resolve, reject) => {
            const child = spawn(
                process.execPath,
                [
                    "--experimental-strip-types",
                    "--disable-warning=ExperimentalWarning",
                    HOOK_SCRIPT,
                    configFile,
                ],
                { cwd: repo, stdio: ["pipe", "pipe", "ignore"] }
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
                    cwd: repo,
                    tool_input: { command },
                })
            );
        });
    }

    const reasonOf = (run: HookRun): string =>
        JSON.parse(run.stdout).hookSpecificOutput.permissionDecisionReason;

    beforeAll(async () => {
        root = mkdtempSync(path.join(os.tmpdir(), "runner-scan-hook-"));
        remote = path.join(root, "remote.git");
        repo = path.join(root, "repo");
        execFileSync("git", ["init", "-q", "--bare", remote]);
        execFileSync("git", ["init", "-q", "--initial-branch=trunk", repo]);
        git("remote", "add", "origin", `file://${remote}`);
        writeFileSync(path.join(repo, "readme.md"), "hello\n");
        git("add", "readme.md");
        git("commit", "-q", "-m", "init");
        git("push", "-q", "origin", "trunk");

        const fake = path.join(root, "gitleaks");
        writeFileSync(
            fake,
            `#!/bin/sh\nexec '${process.execPath}' '${FAKE_GITLEAKS}' "$@"\n`
        );
        chmodSync(fake, EXECUTABLE);

        server = createServer((req, res) => {
            let body = "";
            req.on("data", (chunk) => {
                body += chunk;
            });
            req.on("end", () => {
                posted.push(JSON.parse(body));
                res.writeHead(HTTP_OK, { "Content-Type": "application/json" });
                res.end('{"data":{}}');
            });
        });
        await new Promise<void>((resolve) =>
            server.listen(0, "127.0.0.1", resolve)
        );
        const { port } = server.address() as AddressInfo;
        configFile = path.join(root, "hook.json");
        writeFileSync(
            configFile,
            JSON.stringify({
                protectedBranches: ["trunk"],
                cardBranch: "feat/x",
                kind: "card",
                apiUrl: `http://127.0.0.1:${port}`,
                runToken: "kbr_run1_secret",
                cardId: "card1",
                stageKey: "develop",
                secretScan: {
                    gitleaks: fake,
                    gitCommonDir: path.join(repo, ".git"),
                },
            })
        );
        git("switch", "-q", "-c", "feat/x");
    });

    afterAll(async () => {
        await new Promise<void>((resolve) => server.close(() => resolve()));
        rmSync(root, { recursive: true, force: true });
    });

    it("refuses a git add and commit on one line by scanning a copy of the index, and leaves the real index alone", async () => {
        posted.length = 0;
        writeFileSync(path.join(repo, "segredo.txt"), `key=${MARKER}\n`);

        const run = await runHook("git add segredo.txt && git commit -m x");

        expect(run.code).toBe(0);
        const reason = reasonOf(run);
        expect(reason).toContain("`segredo.txt:1`");
        expect(reason).toContain("`fake-rule`");
        expect(reason).not.toContain(MARKER);
        expect(posted).toHaveLength(1);
        expect(posted[0]?.markdown).toContain("`segredo.txt:1`");
        expect(git("diff", "--cached", "--name-only")).toBe("");
        rmSync(path.join(repo, "segredo.txt"));
    });

    it("lets a commit with nothing staged through", async () => {
        posted.length = 0;

        expect(await runHook("git commit -m x")).toEqual({
            stdout: "",
            code: 0,
        });
        expect(posted).toEqual([]);
    });

    it("refuses a push of a branch the remote does not have yet when a local commit carries the secret", async () => {
        writeFileSync(path.join(repo, "segredo.txt"), `key=${MARKER}\n`);
        git("add", "segredo.txt");
        git("commit", "-q", "-m", "leak");

        const run = await runHook("git push -u origin feat/x");

        expect(reasonOf(run)).toContain("`segredo.txt:1`");
        expect(reasonOf(run)).toContain("git commit --amend");
        expect(git("ls-remote", "--heads", "origin", "feat/x")).toBe("");
    });

    it("does not scan again a commit the remote already has", async () => {
        git("push", "-q", "-u", "origin", "feat/x");
        writeFileSync(path.join(repo, "clean.md"), "fine\n");
        git("add", "clean.md");
        git("commit", "-q", "-m", "clean");

        expect(await runHook("git push")).toEqual({ stdout: "", code: 0 });
    });

    it("does not scan or run git add in a repository outside the card's clone", async () => {
        const nested = path.join(repo, "nested");
        const marker = path.join(root, "fsmonitor-ran");
        const monitor = path.join(root, "monitor.sh");
        mkdirSync(nested);
        execFileSync("git", ["init", "-q", nested]);
        writeFileSync(monitor, `#!/bin/sh\ntouch '${marker}'\n`);
        chmodSync(monitor, EXECUTABLE);
        execFileSync("git", [
            "-C",
            nested,
            "config",
            "core.fsmonitor",
            monitor,
        ]);
        writeFileSync(path.join(nested, "f"), `key=${MARKER}\n`);

        const run = await runHook(
            "git -C nested add f && git -C nested commit -m y"
        );

        expect(run).toEqual({ stdout: "", code: 0 });
        expect(existsSync(marker)).toBe(false);
        rmSync(nested, { recursive: true, force: true });
    });
});
