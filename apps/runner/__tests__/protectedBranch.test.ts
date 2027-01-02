import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
    findGitWrites,
    findProtectedWrite,
    headOfGit,
    type ProtectedWrite,
    refusalNote,
    refusalReason,
    splitCommands,
} from "../src/protected-branch.ts";

const PROTECTED = ["main", "master", "production", "production-backup"];
const CWD = "/work/repo";
const LONGER_THAN_A_BRANCH_NAME = 201;

function check(
    command: string,
    head: string | null = "feat/x",
    protectedBranches: readonly string[] = PROTECTED
): ProtectedWrite | null {
    return findProtectedWrite(command, {
        cwd: CWD,
        protectedBranches,
        headOf: () => head,
    });
}

describe("findGitWrites", () => {
    const summary = (command: string) =>
        findGitWrites(command, CWD).map((git) => [git.subcommand, git.dir]);

    it("lists add and commit in the order of the line", () => {
        expect(summary("git add a b && git commit -m x")).toEqual([
            ["add", CWD],
            ["commit", CWD],
        ]);
    });

    it("follows a cd and -C to the directory git runs in", () => {
        expect(summary("cd sub && git -C .. commit -m x")).toEqual([
            ["commit", CWD],
        ]);
    });

    it("ignores git inside a string and subcommands that write nothing", () => {
        expect(summary('echo "git commit"')).toEqual([]);
        expect(summary("git status && git diff")).toEqual([]);
    });
});

describe("findProtectedWrite", () => {
    it("refuses a commit with HEAD on a protected branch and lets it through on the card's", () => {
        expect(check("git commit -m x", "main")).toEqual({
            kind: "commit",
            branch: "main",
        });
        expect(check("git commit -m x", "feat/x")).toBeNull();
        expect(check("git add . && git commit -m x", "production")).toEqual({
            kind: "commit",
            branch: "production",
        });
    });

    it("lets a commit through when HEAD is unknown", () => {
        expect(check("git commit -m x", null)).toBeNull();
    });

    it("reads HEAD in the directory given by -C", () => {
        const dirs: string[] = [];
        const refusal = findProtectedWrite("git -C ../other commit -m x", {
            cwd: CWD,
            protectedBranches: PROTECTED,
            headOf: (dir) => {
                dirs.push(dir);
                return dir === "/work/other" ? "main" : "feat/x";
            },
        });

        expect(dirs).toEqual(["/work/other"]);
        expect(refusal).toEqual({ kind: "commit", branch: "main" });
    });

    it("skips git's global options before the subcommand", () => {
        expect(
            check("git -c user.name=x --no-pager commit -m x", "master")
        ).toEqual({ kind: "commit", branch: "master" });
        expect(check("GIT_AUTHOR_NAME=x git commit -m y", "main")).toEqual({
            kind: "commit",
            branch: "main",
        });
    });

    it("refuses a push whose destination is protected", () => {
        for (const [command, branch] of [
            ["git push origin main", "main"],
            ["git push origin HEAD:main", "main"],
            ["git push origin feat/x:refs/heads/main", "main"],
            ["git push origin :production", "production"],
            ["git push origin feat/x main", "main"],
            ["git push -d origin master", "master"],
        ] as const) {
            expect(check(command)).toEqual({ kind: "push", branch });
        }
    });

    it("reads a push with no refspec, or to HEAD, as a push of the current branch", () => {
        expect(check("git push", "main")).toEqual({
            kind: "push",
            branch: "main",
        });
        expect(check("git push origin", "main")).toEqual({
            kind: "push",
            branch: "main",
        });
        expect(check("git push origin HEAD", "main")).toEqual({
            kind: "push",
            branch: "main",
        });
        expect(check("git push", "feat/x")).toBeNull();
        expect(check("git push -u origin HEAD", "feat/x")).toBeNull();
    });

    it("refuses pushing every branch", () => {
        expect(check("git push --all origin")).toEqual({
            kind: "push",
            branch: null,
        });
        expect(check("git push --mirror origin")).toEqual({
            kind: "push",
            branch: null,
        });
    });

    it("refuses any forced push, even of the card's branch", () => {
        for (const command of [
            "git push -f origin feat/x",
            "git push --force origin feat/x",
            "git push --force-with-lease",
            "git push --force-with-lease=feat/x:abc origin feat/x",
            "git push --force-if-includes origin feat/x",
            "git push -fu origin feat/x",
            "git push origin +feat/x",
        ]) {
            expect(check(command)?.kind).toBe("force_push");
        }
        expect(check("git push -f origin feat/x")).toEqual({
            kind: "force_push",
            branch: "feat/x",
        });
        expect(check("git push --force")).toEqual({
            kind: "force_push",
            branch: null,
        });
    });

    it("lets through pushes of the card's branch and commands that do not write", () => {
        for (const command of [
            "git push origin feat/x",
            "git push -u origin feat/x",
            "git push --set-upstream origin feat/x 2>&1",
            "git push origin feat/x > /tmp/out.txt",
            "git push -o ci.skip origin feat/x",
            "git status",
            "git log main",
            "git fetch origin main",
            "git merge --no-edit origin/main",
            "pnpm test",
        ]) {
            expect(check(command, "feat/x")).toBeNull();
        }
    });

    it("reads a git push inside quotes as text, not as a command", () => {
        expect(check('echo "git push origin main"')).toBeNull();
        expect(
            check("git commit -m 'git push origin main'", "feat/x")
        ).toBeNull();
    });

    it("finds the git command in any part of a command line", () => {
        expect(check("pnpm test; git push origin main")).toEqual({
            kind: "push",
            branch: "main",
        });
        expect(check("pnpm test || git push origin main")).toEqual({
            kind: "push",
            branch: "main",
        });
        expect(check("pnpm test\ngit push origin main")).toEqual({
            kind: "push",
            branch: "main",
        });
        expect(check("(git push origin main)")).toEqual({
            kind: "push",
            branch: "main",
        });
    });

    it("uses the board's own list of protected branches", () => {
        expect(check("git push origin develop", "feat/x", ["develop"])).toEqual(
            { kind: "push", branch: "develop" }
        );
        expect(
            check("git push origin master", "feat/x", ["develop"])
        ).toBeNull();
        expect(check("git commit -m x", "master", ["develop"])).toBeNull();
    });
});

describe("findProtectedWrite with shell syntax around git", () => {
    it("finds a git command inside backticks", () => {
        expect(check("echo `git push origin main`")).toEqual({
            kind: "push",
            branch: "main",
        });
    });

    it("finds a git command after a reserved word or inside braces", () => {
        for (const command of [
            "{ git push origin main; }",
            "! git push origin main",
            "if git push origin main; then echo ok; fi",
            "if true; then git push origin main; fi",
            "if false; then :; else git push origin main; fi",
            "while true; do git push origin main; done",
            "until false; do git push origin main; done",
        ]) {
            expect(check(command)).toEqual({ kind: "push", branch: "main" });
        }
        expect(check("{ git commit -m x; }", "main")).toEqual({
            kind: "commit",
            branch: "main",
        });
    });

    it("reads a git command spelled in another case as git", () => {
        expect(check("GIT push origin main")).toEqual({
            kind: "push",
            branch: "main",
        });
        expect(check("Git commit -m x", "main")).toEqual({
            kind: "commit",
            branch: "main",
        });
        expect(check("/usr/bin/GIT push origin main")).toEqual({
            kind: "push",
            branch: "main",
        });
    });
});

describe("findProtectedWrite after a cd on the same line", () => {
    function headsSeen(command: string, heads: Record<string, string>) {
        const dirs: string[] = [];
        const refusal = findProtectedWrite(command, {
            cwd: CWD,
            protectedBranches: PROTECTED,
            headOf: (dir) => {
                dirs.push(dir);
                return heads[dir] ?? "feat/x";
            },
        });
        return { dirs, refusal };
    }

    it("reads HEAD in the directory a cd moved to", () => {
        const { dirs, refusal } = headsSeen("cd /clones/base && git push", {
            "/clones/base": "main",
        });

        expect(dirs).toEqual(["/clones/base"]);
        expect(refusal).toEqual({ kind: "push", branch: "main" });
    });

    it("resolves a relative cd and a pushd against the current directory", () => {
        expect(
            headsSeen("cd ../base; git commit -m x", { "/work/base": "main" })
                .refusal
        ).toEqual({ kind: "commit", branch: "main" });
        expect(
            headsSeen("pushd /clones/base && git push", {
                "/clones/base": "production",
            }).refusal
        ).toEqual({ kind: "push", branch: "production" });
    });

    it("follows every cd in order", () => {
        expect(headsSeen("cd /a && cd b && git push", {}).dirs).toEqual([
            "/a/b",
        ]);
    });

    it("takes cd with no argument, ~ and ~/ to the home directory", () => {
        const home = os.homedir();
        expect(headsSeen("cd && git push", {}).dirs).toEqual([home]);
        expect(headsSeen("cd ~ && git push", {}).dirs).toEqual([home]);
        expect(headsSeen("cd ~/base && git push", {}).dirs).toEqual([
            path.join(home, "base"),
        ]);
    });

    it("keeps the directory on cd -", () => {
        expect(headsSeen("cd - && git push", {}).dirs).toEqual([CWD]);
    });

    it("lets the push through when the cd lands on the card's branch", () => {
        expect(
            headsSeen("cd /clones/card && git push", {
                "/clones/card": "feat/x",
            }).refusal
        ).toBeNull();
    });
});

describe("refusalNote for a forced push", () => {
    const withoutTarget =
        "O runner recusou uma tentativa de envio forçado. O agente recebeu o motivo e pode seguir na branch do card.";

    it("names the destination only when it is a plain branch name", () => {
        expect(refusalNote({ kind: "force_push", branch: "feat/x" })).toBe(
            "O runner recusou uma tentativa de envio forçado para `feat/x`. O agente recebeu o motivo e pode seguir na branch do card."
        );
        for (const branch of [
            "x;y",
            "$(whoami)",
            "feat/x`id`",
            "https://x:ghp_secret@github.com/o/r.git",
            "a".repeat(LONGER_THAN_A_BRANCH_NAME),
        ]) {
            expect(refusalNote({ kind: "force_push", branch })).toBe(
                withoutTarget
            );
        }
    });

    it("leaves a quoted destination out of the note", () => {
        const refusal = check("git push --force origin 'x;y'");

        expect(refusal).toEqual({ kind: "force_push", branch: "x;y" });
        expect(refusalNote(refusal as ProtectedWrite)).toBe(withoutTarget);
    });
});

describe("headOfGit", () => {
    let root: string;
    const git = (...args: string[]) =>
        execFileSync("git", args, { cwd: root, stdio: "ignore" });

    beforeAll(() => {
        root = mkdtempSync(path.join(os.tmpdir(), "runner-head-"));
        git("init", "--initial-branch=main");
        git(
            "-c",
            "user.name=qa",
            "-c",
            "user.email=qa@example.com",
            "commit",
            "--allow-empty",
            "-m",
            "init"
        );
    });

    afterAll(() => {
        rmSync(root, { recursive: true, force: true });
    });

    it("reads the current branch", () => {
        expect(headOfGit(root)).toBe("main");
        git("switch", "-q", "-c", "feat/x");
        expect(headOfGit(root)).toBe("feat/x");
    });

    it("returns null on a detached HEAD", () => {
        git("switch", "-q", "--detach");
        expect(headOfGit(root)).toBeNull();
    });

    it("returns null outside a repository", () => {
        expect(headOfGit(path.join(root, "missing"))).toBeNull();
    });
});

describe("splitCommands", () => {
    it("keeps quoted text in one word and splits on shell separators", () => {
        expect(
            splitCommands(`git commit -m "a b" && echo 'c;d' | cat; x & y`)
        ).toEqual([
            ["git", "commit", "-m", "a b"],
            ["echo", "c;d"],
            ["cat"],
            ["x"],
            ["y"],
        ]);
    });

    it("joins a line continued with a backslash", () => {
        expect(splitCommands("git push \\\n  origin main")).toEqual([
            ["git", "push", "origin", "main"],
        ]);
    });

    it("does not split on the ampersand of a redirection", () => {
        expect(splitCommands("git push 2>&1")).toEqual([
            ["git", "push", "2>&1"],
        ]);
    });
});

describe("refusal texts", () => {
    it("tells the agent what was refused and where to work", () => {
        expect(
            refusalReason(
                { kind: "commit", branch: "main" },
                "feat/search-cards"
            )
        ).toBe(
            "O agent-board recusou este commit: a branch atual, `main`, é protegida neste board. Trabalhe na branch do card, `feat/search-cards`."
        );
        expect(
            refusalReason({ kind: "push", branch: "main" }, "feat/search-cards")
        ).toBe(
            "O agent-board recusou este envio: o destino `main` é uma branch protegida neste board. Envie só a branch do card, `feat/search-cards`."
        );
        expect(
            refusalReason({ kind: "force_push", branch: "feat/x" }, "feat/x")
        ).toBe(
            "O agent-board recusou este envio: envio forçado não é permitido nas sessões do board."
        );
        expect(
            refusalReason({ kind: "push", branch: null }, "feat/x")
        ).toContain("todas as branches");
    });

    it("names the branch on the card and never the command", () => {
        expect(refusalNote({ kind: "push", branch: "main" })).toBe(
            "O runner recusou uma tentativa de envio para `main` (branch protegida). O agente recebeu o motivo e pode seguir na branch do card."
        );
        expect(refusalNote({ kind: "commit", branch: "main" })).toContain(
            "commit em `main`"
        );
        expect(refusalNote({ kind: "force_push", branch: null })).toBe(
            "O runner recusou uma tentativa de envio forçado. O agente recebeu o motivo e pode seguir na branch do card."
        );
    });
});

describe("findProtectedWrite on a cycle branch", () => {
    const protectedBranches = [...PROTECTED, "cycle/x"];

    it("refuses a commit on it and a push to it", () => {
        expect(
            check("git commit -m x", "cycle/x", protectedBranches)
        ).not.toBeNull();
        expect(
            check("git push origin cycle/x", "feat/x", protectedBranches)
        ).not.toBeNull();
    });
});
