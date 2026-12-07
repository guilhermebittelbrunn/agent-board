import { spawnSync } from "node:child_process";
import {
    mkdirSync,
    mkdtempSync,
    readFileSync,
    rmSync,
    symlinkSync,
    writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { KIT_VERSION } from "../src/kit";

const ROOT = fileURLToPath(new URL("../../../", import.meta.url));
const APPLY = join(ROOT, "kit/apply.mjs");
const START = "<!-- board-mode:start -->";
const END = "<!-- board-mode:end -->";
const ANALYZE = ".claude/commands/analyze.md";
const CHANGED_LINE = /^(created|patched|wrote|updated)/m;
const GATES_LINE = /Rode os gates do repositório[^\n]*/;
const START_LINE = /(<!-- board-mode:start -->\n)/;
const VERSION_FILE = ".kanban/kit-version";

const kitSection = (file: string) => {
    const text = readFileSync(join(ROOT, "kit/commands", file), "utf8");
    return text.slice(0, text.indexOf(END) + END.length);
};

let target: string;

const run = (...args: string[]) =>
    spawnSync(process.execPath, [APPLY, target, ...args], {
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
    });
const read = (path: string) => readFileSync(join(target, path), "utf8");
const write = (path: string, content: string) => {
    mkdirSync(dirname(join(target, path)), { recursive: true });
    writeFileSync(join(target, path), content);
};

beforeEach(() => {
    target = mkdtempSync(join(tmpdir(), "kit-apply-"));
    write(ANALYZE, "# Analyze\n\nIntro.\n\n## Passo 1\n\nFaça.\n");
});

afterEach(() => {
    rmSync(target, { recursive: true, force: true });
});

describe("apply.mjs install", () => {
    it("creates what is missing, writes the version and is idempotent", () => {
        const first = run();
        expect(first.status).toBe(0);
        expect(first.stdout).toContain(`wrote ${VERSION_FILE}`);
        expect(read(VERSION_FILE)).toBe(`${KIT_VERSION}\n`);
        expect(read(ANALYZE)).toContain(kitSection("analyze.md"));

        const snapshot = read(ANALYZE);
        const second = run();
        expect(second.status).toBe(0);
        expect(second.stdout).toContain(`kept ${VERSION_FILE}`);
        expect(second.stdout).not.toMatch(CHANGED_LINE);
        expect(read(ANALYZE)).toBe(snapshot);
    });

    it("leaves an outdated section and the version alone", () => {
        run();
        write(ANALYZE, read(ANALYZE).replace("Siga [", "Ignore ["));
        rmSync(join(target, VERSION_FILE));
        const before = read(ANALYZE);

        const result = run();

        expect(result.status).toBe(0);
        expect(result.stdout).toContain(`outdated ${ANALYZE}`);
        expect(result.stdout).toContain("kit-version not written: 1 managed");
        expect(result.stdout).toContain("--update");
        expect(read(ANALYZE)).toBe(before);
        expect(() => read(VERSION_FILE)).toThrow();
    });

    it("does not touch a Modo board section without markers", () => {
        const unmarked = "# A\n\n## Modo board\n\nAntigo.\n";
        write(ANALYZE, unmarked);

        const result = run();

        expect(result.stdout).toContain(`unmarked ${ANALYZE}`);
        expect(read(ANALYZE)).toBe(unmarked);
        expect(run("--check").status).toBe(1);
    });
});

describe("apply.mjs --update", () => {
    const drift = () => {
        run();
        write(ANALYZE, read(ANALYZE).replace("Siga [", "Ignore ["));
    };

    it("swaps only the managed section", () => {
        drift();
        const outside = read(ANALYZE).split(START)[0];

        const result = run("--update", "--yes");

        expect(result.status).toBe(0);
        expect(read(ANALYZE)).toContain(kitSection("analyze.md"));
        expect(read(ANALYZE).startsWith(outside)).toBe(true);
        expect(read(ANALYZE).endsWith("## Passo 1\n\nFaça.\n")).toBe(true);
        expect(run("--check").status).toBe(0);
    });

    it("prints the diff and writes nothing without a TTY and without --yes", () => {
        drift();
        const before = read(ANALYZE);

        const result = run("--update");

        expect(result.status).toBe(1);
        expect(result.stdout).toContain("Nothing written");
        expect(read(ANALYZE)).toBe(before);
    });

    it("keeps the repository's own gates line in fix-checks", () => {
        run();
        const path = ".claude/commands/fix-checks.md";
        const custom = read(path)
            .replace(GATES_LINE, "Rode pnpm check.")
            .replace(START_LINE, "$1X ");
        write(path, custom);

        run("--update", "--yes");

        expect(read(path)).toContain("Rode pnpm check.");
        expect(read(path)).not.toContain("\nX ");
    });

    it("replaces up to the next section when the end marker is gone", () => {
        run();
        const section = kitSection("analyze.md");
        write(
            ANALYZE,
            read(ANALYZE).replace(section, section.replace(END, "").trimEnd())
        );

        const result = run("--update", "--yes");

        expect(result.stdout).toContain("end marker missing");
        expect(read(ANALYZE)).toContain(section);
        expect(read(ANALYZE)).toContain("\n\n## Passo 1\n\nFaça.\n");
        expect(run("--check").status).toBe(0);
    });
});

describe("apply.mjs --check", () => {
    it("exits 0 when everything matches and 1 otherwise, without writing", () => {
        run();
        expect(run("--check").status).toBe(0);

        write(ANALYZE, read(ANALYZE).replace("Siga [", "Ignore ["));
        const before = read(ANALYZE);
        const result = run("--check");

        expect(result.status).toBe(1);
        expect(result.stdout).toContain(`outdated ${ANALYZE}`);
        expect(read(ANALYZE)).toBe(before);
    });

    it("exits 1 when the version file is missing", () => {
        run();
        rmSync(join(target, VERSION_FILE));
        expect(run("--check").status).toBe(1);
    });

    it("runs when the script path goes through a symlink", () => {
        const linkDir = mkdtempSync(join(tmpdir(), "kit-link-"));
        try {
            const link = join(linkDir, "kit");
            symlinkSync(join(ROOT, "kit"), link);
            const empty = mkdtempSync(join(tmpdir(), "kit-empty-"));
            try {
                const result = spawnSync(
                    process.execPath,
                    [join(link, "apply.mjs"), empty, "--check"],
                    { encoding: "utf8" }
                );
                expect(result.status).toBe(1);
                expect(result.stdout).toContain("missing .kanban/board.yml");
            } finally {
                rmSync(empty, { recursive: true, force: true });
            }
        } finally {
            rmSync(linkDir, { recursive: true, force: true });
        }
    });

    it("prints the usage for an unknown flag or a missing target", () => {
        expect(run("--nope").status).toBe(1);
        const noTarget = spawnSync(process.execPath, [APPLY], {
            encoding: "utf8",
        });
        expect(noTarget.status).toBe(1);
        expect(noTarget.stderr).toContain("Usage:");
    });
});
