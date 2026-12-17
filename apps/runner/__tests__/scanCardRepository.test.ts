import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
    runQuietly,
    type ScanDeps,
    type ScanScope,
    type ScanTarget,
    scanCardRepository,
} from "../src/secret-scan.ts";

const GITLEAKS = "/fake/gitleaks";

let base: string;
let card: string;
let outside: string;
let linked: string;
let gitleaksCalls: string[][];

function git(dir: string, ...args: string[]) {
    execFileSync("git", ["-C", dir, ...args], { stdio: "ignore" });
}

function makeDeps(): ScanDeps {
    return {
        now: () => 0,
        run: (file, args, options) => {
            if (file === GITLEAKS) {
                gitleaksCalls.push(args);
                return Promise.resolve({
                    code: 0,
                    timedOut: false,
                    stdout: "",
                    stderr: "",
                });
            }
            return runQuietly(file, args, options);
        },
    };
}

function scopeOf(dir: string): ScanScope {
    return { gitleaks: GITLEAKS, gitCommonDir: path.join(dir, ".git") };
}

beforeAll(() => {
    base = realpathSync(mkdtempSync(path.join(os.tmpdir(), "card-scope-")));
    card = path.join(base, "card");
    outside = path.join(base, "outside");
    linked = path.join(base, "linked");
    mkdirSync(card);
    mkdirSync(outside);
    for (const dir of [card, outside]) {
        git(dir, "init", "-q");
        git(dir, "config", "user.email", "qa@example.com");
        git(dir, "config", "user.name", "qa");
        git(dir, "commit", "-q", "--allow-empty", "-m", "init");
    }
    git(card, "worktree", "add", "-q", linked, "-b", "linked");
});

afterAll(() => {
    rmSync(base, { recursive: true, force: true });
});

describe("scanCardRepository", () => {
    it("skips Gitleaks for a repository other than the card's clone", async () => {
        gitleaksCalls = [];
        const target: ScanTarget = {
            kind: "commit",
            dir: outside,
            replay: [],
        };

        const result = await scanCardRepository(
            target,
            scopeOf(card),
            makeDeps()
        );

        expect(result).toEqual({ status: "clean" });
        expect(gitleaksCalls).toEqual([]);
    });

    it("runs Gitleaks for the card's clone", async () => {
        gitleaksCalls = [];

        const result = await scanCardRepository(
            { kind: "commit", dir: card, replay: [] },
            scopeOf(card),
            makeDeps()
        );

        expect(result).toEqual({ status: "clean" });
        expect(gitleaksCalls).toHaveLength(1);
    });

    it("accepts a linked worktree that shares the card's git directory", async () => {
        gitleaksCalls = [];

        await scanCardRepository(
            { kind: "push", dir: linked, revisions: ["HEAD"] },
            scopeOf(card),
            makeDeps()
        );

        expect(gitleaksCalls).toHaveLength(1);
    });

    it("compares real paths, so a symlink to the clone still counts", async () => {
        gitleaksCalls = [];
        const alias = path.join(base, "alias");
        execFileSync("ln", ["-s", card, alias]);

        await scanCardRepository(
            { kind: "commit", dir: alias, replay: [] },
            scopeOf(card),
            makeDeps()
        );

        expect(gitleaksCalls).toHaveLength(1);
    });

    it("does not scan a directory that is not a repository", async () => {
        gitleaksCalls = [];
        const plain = path.join(base, "plain");
        mkdirSync(plain);

        const result = await scanCardRepository(
            { kind: "commit", dir: plain, replay: [] },
            scopeOf(card),
            makeDeps()
        );

        expect(result).toEqual({ status: "clean" });
        expect(gitleaksCalls).toEqual([]);
    });

    it("drops a git add that targets another repository from the replay", async () => {
        const seen: string[][] = [];
        const deps = makeDeps();
        const spy: ScanDeps = {
            now: deps.now,
            run: (file, args, options) => {
                if (file === "git" && args.includes("add")) {
                    seen.push(args);
                }
                return deps.run(file, args, options);
            },
        };

        await scanCardRepository(
            {
                kind: "commit",
                dir: card,
                replay: [
                    { dir: outside, args: ["."] },
                    { dir: card, args: ["."] },
                ],
            },
            scopeOf(card),
            spy
        );

        expect(seen.some((args) => args.includes(outside))).toBe(false);
        expect(seen.some((args) => args.includes(card))).toBe(true);
    });
});
