/** biome-ignore-all lint/style/noMagicNumbers: counts and sizes are the fixtures of these cases; naming each one would hide what the case proves. */
import { describe, expect, it } from "vitest";
import {
    blockedBy,
    splitShell,
    suggestAllowRules,
} from "../src/permission-denial.ts";

const ctx = { worktreeDir: "/home/me/.runner/worktrees/w1", home: "/home/me" };
const none = { runner: [], repository: [] };
const suggest = (name: string, input: Record<string, unknown>) =>
    suggestAllowRules(name, input, ctx);

describe("splitShell", () => {
    it("splits at the operators and keeps quoted ones", () => {
        expect(splitShell("cd a && pnpm b ; ls | wc || true")).toEqual([
            "cd a",
            "pnpm b",
            "ls",
            "wc",
            "true",
        ]);
        expect(splitShell('echo "a && b"')).toEqual(['echo "a && b"']);
    });

    it("refuses a redirect to a file descriptor, which keeps the rule out", () => {
        expect(splitShell("pnpm test 2>&1")).toBeNull();
        expect(suggest("Bash", { command: "pnpm test 2>&1" })).toEqual([]);
    });

    it.each([
        "echo $(id)",
        "echo `id`",
        "cat <<EOF",
        "a\nb",
        'echo "open',
        "a &&",
        "sleep 1 &",
        "(cd a)",
    ])("refuses %j", (command) => {
        expect(splitShell(command)).toBeNull();
    });
});

describe("suggestAllowRules", () => {
    it("uses the exact command, one rule per subcommand", () => {
        expect(suggest("Bash", { command: "pnpm --filter app e2e" })).toEqual([
            "Bash(pnpm --filter app e2e)",
        ]);
        expect(suggest("Bash", { command: "cd apps/app && pnpm e2e" })).toEqual(
            ["Bash(cd apps/app)", "Bash(pnpm e2e)"]
        );
    });

    it("suggests nothing when a rule would be wrong or wider", () => {
        expect(suggest("Bash", { command: "echo $(id)" })).toEqual([]);
        expect(suggest("Bash", { command: "ls *.txt" })).toEqual([]);
        expect(suggest("Bash", { command: "a;b;c;d;e;f" })).toEqual([]);
        expect(suggest("Bash", { command: `echo ${"x".repeat(500)}` })).toEqual(
            []
        );
        const token = `gh${"p"}_${"A1".repeat(18)}`;
        expect(suggest("Bash", { command: `curl ${token}` })).toEqual([]);
        expect(suggest("Bash", { command: "echo /home/me/x" })).toEqual([]);
    });

    it("lists a repeated subcommand once", () => {
        expect(suggest("Bash", { command: "pnpm a && pnpm a" })).toEqual([
            "Bash(pnpm a)",
        ]);
    });

    it("suggests nothing for a part with a backslash escape", () => {
        expect(suggest("Bash", { command: 'echo \\"a && b\\"' })).toEqual([]);
    });

    it("writes paths relative to the worktree, the home or the root", () => {
        expect(
            suggest("Read", { file_path: `${ctx.worktreeDir}/src/a.ts` })
        ).toEqual(["Read(./src/a.ts)"]);
        expect(suggest("Edit", { file_path: "src/a.ts" })).toEqual([
            "Edit(./src/a.ts)",
        ]);
        expect(suggest("Write", { file_path: "/home/me/notes/a.md" })).toEqual([
            "Edit(~/notes/a.md)",
        ]);
        expect(suggest("Read", { file_path: "/etc/hosts" })).toEqual([
            "Read(//etc/hosts)",
        ]);
        expect(suggest("Grep", { path: "/etc", pattern: "x" })).toEqual([
            "Read(//etc)",
        ]);
        expect(suggest("Glob", { pattern: "**/*.ts" })).toEqual([]);
    });

    it("covers web and other tools", () => {
        expect(
            suggest("WebFetch", { url: "https://docs.x.dev/a?b=1" })
        ).toEqual(["WebFetch(domain:docs.x.dev)"]);
        expect(suggest("WebFetch", { url: "not a url" })).toEqual([]);
        expect(suggest("WebSearch", { query: "x" })).toEqual(["WebSearch"]);
        expect(suggest("mcp__x__do", {})).toEqual(["mcp__x__do"]);
    });
});

describe("blockedBy", () => {
    const rules = {
        runner: [
            "Read(~/.ssh/**)",
            "Read(//home/me/.agent-board-runner/runs/**)",
            "Read(//home/me/.agent-board-runner/config.json)",
            "Bash(git commit:*)",
            "WebFetch",
        ],
        repository: [
            "Bash(rm *)",
            "Read(./.env)",
            "WebFetch(domain:*.evil.dev)",
        ],
    };
    const check = (name: string, input: Record<string, unknown>) =>
        blockedBy(name, input, rules, ctx);

    it("attributes the runner's own deny list", () => {
        expect(check("Read", { file_path: "/home/me/.ssh/id_ed25519" })).toBe(
            "runner"
        );
        expect(
            check("Read", {
                file_path: "/home/me/.agent-board-runner/runs/r1/token",
            })
        ).toBe("runner");
        expect(
            check("Read", {
                file_path: "/home/me/.agent-board-runner/config.json",
            })
        ).toBe("runner");
        expect(check("WebFetch", { url: "https://a.dev" })).toBe("runner");
        expect(check("Bash", { command: "git add . && git commit -m x" })).toBe(
            "runner"
        );
    });

    it("attributes the repository's deny list", () => {
        expect(check("Bash", { command: "rm -rf dist" })).toBe("repository");
        expect(check("Read", { file_path: `${ctx.worktreeDir}/.env` })).toBe(
            "repository"
        );
        expect(check("Grep", { path: ".env", pattern: "x" })).toBe(
            "repository"
        );
    });

    it("is null without a match and for formats it cannot read", () => {
        expect(check("Bash", { command: "pnpm test" })).toBeNull();
        expect(check("Read", { file_path: "/home/me/.sshx/a" })).toBeNull();
        expect(check("Read", { file_path: "src/a.ts" })).toBeNull();
        expect(
            blockedBy(
                "Bash",
                { command: "ls" },
                { ...none, repository: ["Bash(*weird"] },
                ctx
            )
        ).toBeNull();
        expect(check("WebFetch", { url: "https://x.evil.dev" })).toBe("runner");
    });
});
