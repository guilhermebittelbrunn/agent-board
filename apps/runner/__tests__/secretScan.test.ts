import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
    gitleaksSupport,
    parseGitleaksReport,
    type RunOptions,
    type RunResult,
    type ScanDeps,
    type ScanTarget,
    type SecretFinding,
    scanFailureNote,
    scanTarget,
    secretRefusalNote,
    secretRefusalReason,
    secretScanTargets,
} from "../src/secret-scan.ts";

const CWD = "/work/repo";
const VALUE = "AKIAQYLPMTMJOQRZWXDV";
const LISTED = 5;
const TOTAL = 7;
const LISTED_LINE = /^- `/gm;

describe("secretScanTargets", () => {
    const targets = (command: string) => secretScanTargets(command, CWD);

    it("scans the index as it is for a plain commit", () => {
        expect(targets("git commit -m x")).toEqual([
            { kind: "commit", dir: CWD, replay: [] },
        ]);
    });

    it("replays the git add of the same line before the commit", () => {
        expect(targets("git add . && git commit -m x")).toEqual([
            {
                kind: "commit",
                dir: CWD,
                replay: [{ dir: CWD, args: ["."] }],
            },
        ]);
    });

    it("replays add -u for -a, also grouped, but not for a message that reads -a", () => {
        expect(targets("git commit -am x")[0]).toMatchObject({
            replay: [{ dir: CWD, args: ["-u"] }],
        });
        expect(targets("git commit -a -m x")[0]).toMatchObject({
            replay: [{ dir: CWD, args: ["-u"] }],
        });
        expect(targets('git commit -m "-a"')[0]).toMatchObject({ replay: [] });
        expect(targets("git commit --message -a")[0]).toMatchObject({
            replay: [],
        });
    });

    it("replays the paths a commit names", () => {
        expect(targets("git commit -m x -- a.txt")[0]).toMatchObject({
            replay: [{ dir: CWD, args: ["--", "a.txt"] }],
        });
        expect(targets("git commit -m x a.txt b.txt")[0]).toMatchObject({
            replay: [{ dir: CWD, args: ["--", "a.txt", "b.txt"] }],
        });
    });

    it("does not replay an interactive or dry-run add", () => {
        expect(targets("git add -p && git commit -m x")[0]).toMatchObject({
            replay: [],
        });
        expect(targets("git add -n . && git commit -m x")[0]).toMatchObject({
            replay: [],
        });
    });

    it("forgets the adds a commit already took", () => {
        const [first, second] = targets(
            "git add a && git commit -m x && git commit -m y"
        );
        expect(first).toMatchObject({ replay: [{ dir: CWD, args: ["a"] }] });
        expect(second).toMatchObject({ replay: [] });
    });

    it("scans what a push sends, not what the remote already has", () => {
        expect(targets("git push")).toEqual([
            { kind: "push", dir: CWD, revisions: ["HEAD"] },
        ]);
        expect(targets("git push -u origin feat/x")[0]).toMatchObject({
            revisions: ["feat/x"],
        });
        expect(targets("git push origin +feat/x:feat/y")[0]).toMatchObject({
            revisions: ["feat/x"],
        });
        expect(targets("git push --all")[0]).toMatchObject({
            revisions: ["--branches"],
        });
        expect(targets("git push origin '$(x)'")[0]).toMatchObject({
            revisions: ["HEAD"],
        });
        expect(targets("git push origin -x")[0]).toMatchObject({
            revisions: ["HEAD"],
        });
    });

    it("has nothing to scan in a branch deletion or a command without git writes", () => {
        expect(targets("git push origin :old")).toEqual([]);
        expect(targets("git status")).toEqual([]);
        expect(targets('echo "git commit"')).toEqual([]);
    });
});

type Call = { file: string; args: string[]; options: RunOptions };

const finding = (overrides: Partial<SecretFinding> = {}): SecretFinding => ({
    file: "docs/report.md",
    line: 42,
    rule: "aws-access-token",
    commit: null,
    fingerprint: "docs/report.md:aws-access-token:42",
    ...overrides,
});

const REPORT = JSON.stringify([
    {
        RuleID: "aws-access-token",
        Match: VALUE,
        Secret: VALUE,
        File: "docs/report.md",
        StartLine: 42,
        Commit: "",
        Author: "Ada",
        Email: "ada@example.com",
        Message: "msg",
        Fingerprint: "docs/report.md:aws-access-token:42",
    },
]);

describe("scanTarget", () => {
    let repo: string;
    let indexFile: string;
    let tmpDirs: string[];

    function setup() {
        repo = mkdtempSync(path.join(os.tmpdir(), "scan-test-"));
        indexFile = path.join(repo, "index");
        writeFileSync(indexFile, "real index");
        tmpDirs = [];
    }

    function fakeRun(
        gitleaks: (args: string[], options: RunOptions) => Partial<RunResult>
    ) {
        const calls: Call[] = [];
        const deps: ScanDeps = {
            now: () => 0,
            run: (file, args, options) => {
                calls.push({ file, args, options });
                if (file === "git" && args.includes("--show-toplevel")) {
                    return Promise.resolve(ok(`${repo}\n`));
                }
                if (file === "git" && args.includes("--git-path")) {
                    return Promise.resolve(ok(`${indexFile}\n`));
                }
                if (file === "git") {
                    return Promise.resolve(ok(""));
                }
                const reportPath = args[
                    args.indexOf("--report-path") + 1
                ] as string;
                tmpDirs.push(path.dirname(reportPath));
                const result = gitleaks(args, options);
                return Promise.resolve({ ...ok(""), ...result });
            },
        };
        return { calls, deps };
    }

    const ok = (stdout: string): RunResult => ({
        code: 0,
        timedOut: false,
        stdout,
        stderr: "",
    });
    const writeReport = (args: string[], content: string) =>
        writeFileSync(
            args[args.indexOf("--report-path") + 1] as string,
            content
        );

    it("scans the staged changes from the repository root with a redacted JSON report", async () => {
        setup();
        const { calls, deps } = fakeRun((args) => {
            writeReport(args, "[]");
            return {};
        });

        const result = await scanTarget(
            { kind: "commit", dir: "/work/repo/sub", replay: [] },
            "/bin/gitleaks",
            deps
        );

        expect(result).toEqual({ status: "clean" });
        const scan = calls.find((call) => call.file === "/bin/gitleaks");
        expect(scan?.args).toEqual(
            expect.arrayContaining([
                "git",
                "--staged",
                "--redact",
                "--report-format",
                "json",
            ])
        );
        expect(scan?.args.at(-1)).toBe(".");
        expect(scan?.options.cwd).toBe(repo);
        expect(scan?.options.env?.GIT_INDEX_FILE).toBe(
            process.env.GIT_INDEX_FILE
        );
        rmSync(repo, { recursive: true, force: true });
    });

    it("replays the adds on a copy of the index and leaves the real one alone", async () => {
        setup();
        const { calls, deps } = fakeRun((args) => {
            writeReport(args, "[]");
            return {};
        });

        await scanTarget(
            {
                kind: "commit",
                dir: repo,
                replay: [{ dir: repo, args: ["."] }],
            },
            "/bin/gitleaks",
            deps
        );

        const add = calls.find((call) => call.args.includes("add"));
        const scan = calls.find((call) => call.file === "/bin/gitleaks");
        const copy = add?.options.env?.GIT_INDEX_FILE as string;
        expect(copy).toBeDefined();
        expect(copy).not.toBe(indexFile);
        expect(scan?.options.env?.GIT_INDEX_FILE).toBe(copy);
        expect(existsSync(copy)).toBe(false);
        rmSync(repo, { recursive: true, force: true });
    });

    it("scans the commits a push brings that no remote has", async () => {
        setup();
        const { calls, deps } = fakeRun((args) => {
            writeReport(args, "[]");
            return {};
        });

        await scanTarget(
            { kind: "push", dir: repo, revisions: ["feat/x", "HEAD"] },
            "/bin/gitleaks",
            deps
        );

        const scan = calls.find((call) => call.file === "/bin/gitleaks");
        expect(scan?.args).toContain("--log-opts=feat/x HEAD --not --remotes");
        expect(scan?.args).not.toContain("--staged");
        rmSync(repo, { recursive: true, force: true });
    });

    it("reports the findings when Gitleaks exits non-zero with a readable report", async () => {
        setup();
        const { deps } = fakeRun((args) => {
            writeReport(args, REPORT);
            return { code: 1 };
        });

        const result = await scanTarget(
            { kind: "commit", dir: repo, replay: [] },
            "/bin/gitleaks",
            deps
        );

        expect(result).toEqual({
            status: "leaks",
            findings: [finding()],
        });
        rmSync(repo, { recursive: true, force: true });
    });

    it("is an error, not a refusal, when a non-zero exit leaves no readable finding", async () => {
        setup();
        const missing = fakeRun(() => ({ code: 1 }));
        const broken = fakeRun((args) => {
            writeReport(args, "not json");
            return { code: 1 };
        });
        const empty = fakeRun((args) => {
            writeReport(args, "[]");
            return { code: 126 };
        });
        const target: ScanTarget = { kind: "commit", dir: repo, replay: [] };

        expect(await scanTarget(target, "g", missing.deps)).toEqual({
            status: "error",
            reason: "o relatório do Gitleaks não pôde ser lido",
        });
        expect(await scanTarget(target, "g", broken.deps)).toMatchObject({
            status: "error",
        });
        expect(await scanTarget(target, "g", empty.deps)).toEqual({
            status: "error",
            reason: "o Gitleaks terminou com erro",
        });
        rmSync(repo, { recursive: true, force: true });
    });

    it("is an error when it times out or when a clean exit still wrote to stderr", async () => {
        setup();
        const slow = fakeRun(() => ({ code: -1, timedOut: true }));
        const noisy = fakeRun((args) => {
            writeReport(args, "[]");
            return { stderr: "ERR git: bad revision" };
        });
        const target: ScanTarget = {
            kind: "push",
            dir: repo,
            revisions: ["HEAD"],
        };

        expect(await scanTarget(target, "g", slow.deps)).toEqual({
            status: "error",
            reason: "o Gitleaks não respondeu em 40 s",
        });
        expect(await scanTarget(target, "g", noisy.deps)).toMatchObject({
            status: "error",
        });
        rmSync(repo, { recursive: true, force: true });
    });

    it("removes its temporary folder after a clean scan, a leak and a timeout", async () => {
        setup();
        const outcomes = [
            fakeRun((args) => {
                writeReport(args, "[]");
                return {};
            }),
            fakeRun((args) => {
                writeReport(args, REPORT);
                return { code: 1 };
            }),
            fakeRun(() => ({ code: -1, timedOut: true })),
        ];
        const seen: string[] = [];
        for (const outcome of outcomes) {
            await scanTarget(
                { kind: "commit", dir: repo, replay: [] },
                "g",
                outcome.deps
            );
            seen.push(...tmpDirs);
            tmpDirs.length = 0;
        }

        expect(seen).toHaveLength(outcomes.length);
        for (const dir of seen) {
            expect(existsSync(dir)).toBe(false);
        }
        rmSync(repo, { recursive: true, force: true });
    });
});

describe("parseGitleaksReport", () => {
    it("keeps where and which rule, and drops the secret, the match and who wrote it", () => {
        const [only] = parseGitleaksReport(REPORT) ?? [];

        expect(only).toEqual(finding());
        expect(JSON.stringify(only)).not.toContain(VALUE);
        expect(JSON.stringify(only)).not.toContain("ada@example.com");
        expect(JSON.stringify(only)).not.toContain("Ada");
    });

    it("shortens the commit and cleans the file name, the rule and the fingerprint", () => {
        const [only] =
            parseGitleaksReport(
                JSON.stringify([
                    {
                        File: "a`b\nc.md",
                        StartLine: 1,
                        RuleID: "bad rule!",
                        Commit: "0123456789abcdef0123456789abcdef01234567",
                        Fingerprint: "x`y",
                    },
                ])
            ) ?? [];

        expect(only).toEqual({
            file: "abc.md",
            line: 1,
            rule: "desconhecida",
            commit: "0123456",
            fingerprint: "xy",
        });
    });

    it("is null for a report that is not a JSON list", () => {
        expect(parseGitleaksReport("{")).toBeNull();
        expect(parseGitleaksReport('{"a":1}')).toBeNull();
        expect(parseGitleaksReport("[]")).toEqual([]);
    });
});

describe("refusal and failure texts", () => {
    it("names file, line, rule and fingerprint for a commit, and nothing of the value", () => {
        const reason = secretRefusalReason("commit", [finding()]);
        const note = secretRefusalNote("commit", [finding()]);

        expect(reason).toContain("`docs/report.md:42`");
        expect(reason).toContain("`aws-access-token`");
        expect(reason).toContain("`docs/report.md:aws-access-token:42`");
        expect(reason).toContain("gitleaks:allow");
        expect(note).toBe(
            "O runner recusou um commit: possível segredo em `docs/report.md:42`. O valor não saiu da máquina; o agente recebeu o motivo para corrigir."
        );
        expect(`${reason}${note}`).not.toContain(VALUE);
    });

    it("names the short commit for a push and says how to redo the commits", () => {
        const withCommit = finding({ commit: "abc1234" });

        expect(secretRefusalReason("push", [withCommit])).toContain(
            "`abc1234` `docs/report.md:42`"
        );
        expect(secretRefusalReason("push", [withCommit])).toContain(
            "git commit --amend"
        );
        expect(secretRefusalNote("push", [withCommit])).toContain(
            "`abc1234` `docs/report.md:42`"
        );
    });

    it("lists five findings and counts the rest", () => {
        const many = Array.from({ length: TOTAL }, (_, index) =>
            finding({ line: index + 1 })
        );

        const reason = secretRefusalReason("commit", many);

        expect(reason.match(LISTED_LINE)).toHaveLength(LISTED);
        expect(reason).toContain(`- e outros ${TOTAL - LISTED}`);
        expect(secretRefusalNote("commit", many)).toContain(
            `e outros ${TOTAL - LISTED}`
        );
    });

    it("explains a scan that could not run without quoting Gitleaks", () => {
        expect(scanFailureNote("commit", "o Gitleaks terminou com erro")).toBe(
            "O runner não conseguiu varrer este commit atrás de segredo (o Gitleaks terminou com erro) e deixou seguir. O job de CI, se houver, continua valendo."
        );
        expect(scanFailureNote("push", "x")).toContain("este envio");
    });
});

describe("gitleaksSupport", () => {
    const run = (code: number) => async () => ({
        code,
        timedOut: false,
        stdout: "",
        stderr: "",
    });

    it("says to install it when it is not on PATH", async () => {
        const support = await gitleaksSupport({
            find: () => null,
            run: run(0),
        });

        expect(support).toMatchObject({ ok: false });
        expect(support.ok === false && support.reason).toContain("PATH");
    });

    it("says to update it when it has no git subcommand", async () => {
        const support = await gitleaksSupport({
            find: () => "/bin/gitleaks",
            run: run(1),
        });

        expect(support.ok === false && support.reason).toContain(
            "subcomando `git`"
        );
    });

    it("returns the absolute path when git --help works", async () => {
        expect(
            await gitleaksSupport({ find: () => "/bin/gitleaks", run: run(0) })
        ).toEqual({ ok: true, path: "/bin/gitleaks" });
    });
});
