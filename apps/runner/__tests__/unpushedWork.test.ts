/** biome-ignore-all lint/style/noMagicNumbers: counts and sizes are the fixtures of these cases; naming each one would hide what the case proves. */
import { execFileSync } from "node:child_process";
import { mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runQuietly, type ScanDeps } from "../src/secret-scan.ts";
import { findUnpushedWork } from "../src/unpushed-work.ts";

const BRANCH = "feat/x";
let root = "";

const git = (cwd: string, ...args: string[]) =>
    execFileSync("git", args, { cwd, encoding: "utf8", stdio: "pipe" });

const write = (dir: string, file: string, content = "x\n") =>
    writeFileSync(path.join(dir, file), content);

function commit(dir: string, file: string) {
    write(dir, file, `${file}\n`);
    git(dir, "add", "--", file);
    git(dir, "commit", "-qm", file);
}

/** A clone on the card's branch, with `main` on a bare remote and the branch not there yet. */
function clone(name: string) {
    const bare = path.join(root, `${name}.git`);
    const dir = path.join(root, name);
    git(root, "init", "-q", "--bare", "-b", "main", bare);
    git(root, "clone", "-q", bare, dir);
    for (const [key, value] of [
        ["user.name", "t"],
        ["user.email", "t@localhost"],
        ["commit.gpgsign", "false"],
    ]) {
        git(dir, "config", key, value);
    }
    git(dir, "switch", "-qc", "main");
    write(dir, ".gitignore", "ignored.txt\n");
    write(dir, "kept.txt");
    git(dir, "add", ".");
    git(dir, "commit", "-qm", "base");
    git(dir, "push", "-q", "-u", "origin", "main");
    git(dir, "switch", "-qc", BRANCH);
    return { bare, dir };
}

const check = (dir: string, run: ScanDeps["run"] = runQuietly) =>
    findUnpushedWork(
        {
            worktreeDir: dir,
            gitCommonDir: path.join(dir, ".git"),
            branch: BRANCH,
            baseBranch: "main",
        },
        run
    );

beforeAll(() => {
    root = mkdtempSync(path.join(os.tmpdir(), "unpushed-"));
});

afterAll(() => {
    rmSync(root, { recursive: true, force: true });
});

describe("findUnpushedWork against a real repository", () => {
    it("counts commits until they are pushed", async () => {
        const { dir } = clone("commits");
        expect(await check(dir)).toBeNull();

        commit(dir, "one.txt");
        expect(await check(dir)).toEqual({
            state: "pending",
            commits: 1,
            fileCount: 0,
            files: [],
        });

        git(dir, "push", "-q", "-u", "origin", BRANCH);
        expect(await check(dir)).toBeNull();
        commit(dir, "two.txt");
        expect(await check(dir)).toMatchObject({ commits: 1 });
    });

    it("leaves out the commits a merge of the base brought", async () => {
        const { dir } = clone("merge");
        commit(dir, "mine.txt");
        git(dir, "push", "-q", "-u", "origin", BRANCH);
        git(dir, "switch", "-q", "main");
        commit(dir, "theirs-1.txt");
        commit(dir, "theirs-2.txt");
        git(dir, "push", "-q", "origin", "main");
        git(dir, "switch", "-q", BRANCH);
        git(dir, "merge", "-q", "--no-ff", "--no-edit", "origin/main");

        expect(await check(dir)).toMatchObject({ commits: 1 });
    });

    it("sees a commit made with HEAD off the card's branch", async () => {
        const { dir } = clone("detached");
        git(dir, "switch", "-q", "--detach");
        commit(dir, "loose.txt");

        expect(await check(dir)).toMatchObject({ commits: 1 });
    });

    it("lists modified, new and renamed files, and not the ignored ones", async () => {
        const { dir } = clone("files");
        write(dir, "kept.txt", "changed\n");
        write(dir, "ação nova.txt");
        write(dir, "ignored.txt");
        expect(await check(dir)).toEqual({
            state: "pending",
            commits: 0,
            fileCount: 2,
            files: ["kept.txt", "ação nova.txt"],
        });

        git(dir, "checkout", "-q", "--", "kept.txt");
        rmSync(path.join(dir, "ação nova.txt"));
        renameSync(path.join(dir, "kept.txt"), path.join(dir, "moved.txt"));
        git(dir, "add", "-A");
        expect(await check(dir)).toMatchObject({
            fileCount: 2,
            files: ["kept.txt", "moved.txt"],
        });
    });

    it("leaves out changes inside a submodule, and counts a moved submodule pointer", async () => {
        const { dir } = clone("submodule");
        const inner = clone("submodule-inner").dir;
        git(
            dir,
            "-c",
            "protocol.file.allow=always",
            "submodule",
            "add",
            "-q",
            inner,
            "lib"
        );
        git(dir, "commit", "-qm", "add lib");
        git(dir, "push", "-q", "-u", "origin", BRANCH);

        write(path.join(dir, "lib"), "kept.txt", "changed\n");
        write(path.join(dir, "lib"), "new.txt");
        expect(await check(dir)).toBeNull();

        const sub = path.join(dir, "lib");
        git(sub, "config", "user.name", "t");
        git(sub, "config", "user.email", "t@localhost");
        git(sub, "config", "commit.gpgsign", "false");
        commit(sub, "moved.txt");
        expect(await check(dir)).toMatchObject({
            fileCount: 1,
            files: ["lib"],
        });
    });

    it("answers unchecked outside the card's clone and when git cannot answer", async () => {
        const { dir } = clone("other");
        const elsewhere = clone("elsewhere").dir;

        expect(
            await findUnpushedWork(
                {
                    worktreeDir: elsewhere,
                    gitCommonDir: path.join(dir, ".git"),
                    branch: BRANCH,
                    baseBranch: "main",
                },
                runQuietly
            )
        ).toEqual({ state: "unchecked" });
        write(path.join(dir, ".git"), "index", "broken");
        expect(await check(dir)).toEqual({ state: "unchecked" });
    });
});

describe("findUnpushedWork on what git prints", () => {
    const dir = os.tmpdir();
    const fake =
        (status: string, timedOut = false): ScanDeps["run"] =>
        (_file, args) => {
            const isStatus = args.includes("status");
            let stdout = "0\n";
            if (args.includes("--git-common-dir")) {
                stdout = dir;
            } else if (isStatus) {
                stdout = status;
            }
            return Promise.resolve({
                code: timedOut && isStatus ? -1 : 0,
                timedOut: timedOut && isStatus,
                stdout,
                stderr: "",
            });
        };
    const answer = (run: ScanDeps["run"]) =>
        findUnpushedWork(
            {
                worktreeDir: dir,
                gitCommonDir: dir,
                branch: BRANCH,
                baseBranch: "main",
            },
            run
        );

    it("strips what could break out of a code span, masks secrets and cuts long names", async () => {
        const token = `ghp_${"a".repeat(36)}`;
        const status = ["?? a\n`b`‮.txt", `?? ${token}`, `?? ${"n".repeat(300)}`]
            .map((record) => `${record}\0`)
            .join("");

        expect(await answer(fake(status))).toMatchObject({
            files: ["ab.txt", "***", "n".repeat(200)],
        });
    });

    it("keeps 20 names and the full count", async () => {
        const status = Array.from(
            { length: 23 },
            (_, index) => `?? f${index}\0`
        ).join("");
        const work = await answer(fake(status));

        expect(work).toMatchObject({ fileCount: 23 });
        expect(work).toHaveProperty("files.length", 20);
    });

    it("answers unchecked when git takes too long", async () => {
        expect(await answer(fake("", true))).toEqual({ state: "unchecked" });
    });
});
