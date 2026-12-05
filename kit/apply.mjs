import { spawnSync } from "node:child_process";
import {
    access,
    mkdir,
    mkdtemp,
    readdir,
    readFile,
    rm,
    writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath, pathToFileURL } from "node:url";

const KIT_DIR = dirname(fileURLToPath(import.meta.url));
const START_MARKER = "<!-- board-mode:start -->";
const END_MARKER = "<!-- board-mode:end -->";
const BOARD_CONFIG = join(".kanban", "board.yml");
const SETUP_SCRIPT = join(".kanban", "setup.sh");
const KIT_VERSION_FILE = join(".kanban", "kit-version");
const BOARD_MODE_RULE = join(".claude", "rules", "board-mode.md");
const KIT_COMMANDS = ["resolve-conflicts.md", "fix-checks.md"];
const COMMAND_SECTIONS_DIR = join(KIT_DIR, "commands");
const USAGE =
    "Usage: node kit/apply.mjs <path-to-repository> [--update [--yes] | --check]";
const WRITABLE = {
    install: new Set(["create", "insert"]),
    update: new Set(["create", "insert", "outdated"]),
    check: new Set(),
};
const UNMARKED_SECTION = /^## Modo board/m;
const DIVERGENT = new Set(["outdated", "unmarked"]);

async function exists(path) {
    try {
        await access(path);
        return true;
    } catch {
        return false;
    }
}

async function readIfExists(path) {
    return (await exists(path)) ? await readFile(path, "utf8") : null;
}

function extractSection(text) {
    const start = text.indexOf(START_MARKER);
    const end = text.indexOf(END_MARKER, start);
    if (start === -1 || end === -1) {
        throw new Error("kit file without board-mode markers");
    }
    return text.slice(start, end + END_MARKER.length);
}

function secondHeadingIndex(command, from) {
    const headings = [...command.slice(from).matchAll(/^## /gm)];
    return headings.length < 2 ? -1 : from + headings[1].index;
}

function locateSection(command) {
    const start = command.indexOf(START_MARKER);
    if (start === -1) {
        return UNMARKED_SECTION.test(command)
            ? { kind: "unmarked" }
            : { kind: "absent" };
    }
    const end = command.indexOf(END_MARKER, start);
    if (end !== -1) {
        return { kind: "marked", start, end: end + END_MARKER.length };
    }
    const next = secondHeadingIndex(command, start);
    return {
        kind: "unterminated",
        start,
        end: next === -1 ? command.length : next,
    };
}

function insertSection(command, section) {
    const lines = command.split("\n");
    const firstHeading = lines.findIndex((line) => line.startsWith("## "));
    if (firstHeading === -1) {
        return `${command.trimEnd()}\n\n${section}\n`;
    }
    return [
        ...lines.slice(0, firstHeading),
        section,
        "",
        ...lines.slice(firstHeading),
    ].join("\n");
}

function replaceSection(command, location, section) {
    const before = command.slice(0, location.start);
    const after = command.slice(location.end);
    if (location.kind === "marked") {
        return before + section + after;
    }
    return `${before}${section}\n${after === "" ? "" : `\n${after}`}`;
}

function planSection(path, command, section) {
    const location = locateSection(command);
    if (location.kind === "unmarked") {
        return { path, status: "unmarked" };
    }
    if (location.kind === "absent") {
        return {
            path,
            status: "insert",
            current: command,
            next: insertSection(command, section),
        };
    }
    if (
        location.kind === "marked" &&
        command.slice(location.start, location.end) === section
    ) {
        return { path, status: "kept" };
    }
    return {
        path,
        status: "outdated",
        current: command,
        next: replaceSection(command, location, section),
        note:
            location.kind === "unterminated"
                ? "end marker missing, replacing up to the next section"
                : undefined,
    };
}

async function planWholeFile(relativePath, targetDir) {
    const [current, kit] = await Promise.all([
        readIfExists(join(targetDir, relativePath)),
        readFile(join(KIT_DIR, relativePath), "utf8"),
    ]);
    if (current === null) {
        return { path: relativePath, status: "create", next: kit };
    }
    if (current === kit) {
        return { path: relativePath, status: "kept" };
    }
    return { path: relativePath, status: "outdated", current, next: kit };
}

async function planModel(relativePath, targetDir) {
    const target = join(targetDir, relativePath);
    if (await exists(target)) {
        return { path: relativePath, status: "kept", model: true };
    }
    let next = await readFile(join(KIT_DIR, relativePath), "utf8");
    if (relativePath === BOARD_CONFIG) {
        next = next.replace("name: CHANGE-ME", `name: ${basename(targetDir)}`);
    }
    return { path: relativePath, status: "create", next, model: true };
}

async function planKitCommand(file, targetDir) {
    const relativePath = join(".claude", "commands", file);
    const current = await readIfExists(join(targetDir, relativePath));
    const kit = await readFile(
        join(KIT_DIR, ".claude", "commands", file),
        "utf8"
    );
    if (current === null) {
        return { path: relativePath, status: "create", next: kit };
    }
    return planSection(relativePath, current, extractSection(kit));
}

async function planCommandSection(file, targetDir) {
    const relativePath = join(".claude", "commands", file);
    const current = await readIfExists(join(targetDir, relativePath));
    if (current === null) {
        return { path: relativePath, status: "skipped" };
    }
    const kit = await readFile(join(COMMAND_SECTIONS_DIR, file), "utf8");
    return planSection(relativePath, current, extractSection(kit));
}

async function planKit(targetDir) {
    const sections = (await readdir(COMMAND_SECTIONS_DIR)).sort();
    return [
        await planModel(BOARD_CONFIG, targetDir),
        await planModel(SETUP_SCRIPT, targetDir),
        await planWholeFile(BOARD_MODE_RULE, targetDir),
        ...(await Promise.all(
            KIT_COMMANDS.map((file) => planKitCommand(file, targetDir))
        )),
        ...(await Promise.all(
            sections.map((file) => planCommandSection(file, targetDir))
        )),
    ];
}

const isDivergent = (entry, mode) =>
    DIVERGENT.has(entry.status) ||
    (mode === "check" &&
        (entry.status === "create" || entry.status === "insert") &&
        !entry.model);

function showDiffs(entries, targetDir) {
    return mkdtemp(join(tmpdir(), "kit-diff-")).then(async (dir) => {
        try {
            for (const entry of entries) {
                const current = join(targetDir, entry.path);
                const updated = join(dir, "next");
                await writeFile(updated, entry.next);
                const atual =
                    entry.current === undefined ? "/dev/null" : current;
                const run = spawnSync(
                    "git",
                    ["diff", "--no-index", "--", atual, updated],
                    { stdio: "inherit" }
                );
                if (run.error?.code === "ENOENT") {
                    console.info(`would change ${entry.path}`);
                }
            }
        } finally {
            await rm(dir, { recursive: true, force: true });
        }
    });
}

async function confirm(question) {
    if (!process.stdin.isTTY) {
        return false;
    }
    const rl = createInterface({
        input: process.stdin,
        output: process.stdout,
    });
    try {
        return (await rl.question(question)).trim().toLowerCase() === "y";
    } finally {
        rl.close();
    }
}

const LABELS = {
    install: { create: "created", insert: "patched", outdated: "outdated" },
    update: { create: "created", insert: "patched", outdated: "updated" },
    check: { create: "missing", insert: "missing", outdated: "outdated" },
};

function describeEntry(entry, mode) {
    const label = LABELS[mode][entry.status] ?? entry.status;
    const suffix = entry.status === "skipped" ? " (not found)" : "";
    const note = entry.note ? ` (${entry.note})` : "";
    return `${label} ${entry.path}${suffix}${note}`;
}

async function writeEntries(entries, mode, targetDir) {
    for (const entry of entries) {
        if (WRITABLE[mode].has(entry.status)) {
            const target = join(targetDir, entry.path);
            await mkdir(dirname(target), { recursive: true });
            await writeFile(target, entry.next);
        }
    }
}

async function planVersion(targetDir) {
    const [current, kit] = await Promise.all([
        readIfExists(join(targetDir, KIT_VERSION_FILE)),
        readFile(join(KIT_DIR, KIT_VERSION_FILE), "utf8"),
    ]);
    if (current === kit) {
        return { path: KIT_VERSION_FILE, status: "kept" };
    }
    return {
        path: KIT_VERSION_FILE,
        status: current === null ? "create" : "outdated",
        next: kit,
    };
}

function parseArgs(argv) {
    const flags = argv.filter((arg) => arg.startsWith("--"));
    const positional = argv.filter((arg) => !arg.startsWith("--"));
    const known = new Set(["--update", "--yes", "--check"]);
    const valid =
        positional.length === 1 &&
        flags.every((flag) => known.has(flag)) &&
        !(flags.includes("--check") && flags.length > 1) &&
        !(flags.includes("--yes") && !flags.includes("--update"));
    if (!valid) {
        return null;
    }
    let mode = "install";
    if (flags.includes("--check")) {
        mode = "check";
    } else if (flags.includes("--update")) {
        mode = "update";
    }
    return {
        target: resolve(positional[0]),
        mode,
        yes: flags.includes("--yes"),
    };
}

async function runCheck(plan, targetDir) {
    const version = await planVersion(targetDir);
    const all = [...plan, version];
    for (const entry of all) {
        console.info(describeEntry(entry, "check"));
    }
    const divergent = plan.filter((entry) => isDivergent(entry, "check"));
    await showDiffs(
        divergent.filter((entry) => entry.next),
        targetDir
    );
    process.exitCode =
        divergent.length > 0 || version.status !== "kept" ? 1 : 0;
}

async function approveUpdate(plan, targetDir, yes) {
    const outdated = plan.filter((entry) => entry.status === "outdated");
    if (outdated.length === 0) {
        return true;
    }
    await showDiffs(outdated, targetDir);
    if (yes || (await confirm("Apply these changes? [y/N] "))) {
        return true;
    }
    console.info("Nothing written. Run again with --yes to apply.");
    return false;
}

async function writeVersionIfInSync(plan, mode, targetDir) {
    const remaining = plan.filter(
        (entry) =>
            DIVERGENT.has(entry.status) && !WRITABLE[mode].has(entry.status)
    );
    if (remaining.length > 0) {
        const hint = mode === "install" ? "; run with --update" : "";
        console.info(
            `kit-version not written: ${remaining.length} managed sections differ from the kit${hint}`
        );
        return;
    }
    const version = await planVersion(targetDir);
    if (version.status !== "kept") {
        await writeFile(join(targetDir, KIT_VERSION_FILE), version.next);
    }
    console.info(
        `${version.status === "kept" ? "kept" : "wrote"} ${KIT_VERSION_FILE}`
    );
}

async function main(argv) {
    const args = parseArgs(argv);
    if (args === null) {
        console.error(USAGE);
        process.exitCode = 1;
        return;
    }
    if (!(await exists(args.target))) {
        console.error(`Target not found: ${args.target}\n${USAGE}`);
        process.exitCode = 1;
        return;
    }
    const plan = await planKit(args.target);
    if (args.mode === "check") {
        await runCheck(plan, args.target);
        return;
    }
    if (
        args.mode === "update" &&
        !(await approveUpdate(plan, args.target, args.yes))
    ) {
        process.exitCode = 1;
        return;
    }
    await writeEntries(plan, args.mode, args.target);
    for (const entry of plan) {
        console.info(describeEntry(entry, args.mode));
    }
    await writeVersionIfInSync(plan, args.mode, args.target);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
    await main(process.argv.slice(2));
}
