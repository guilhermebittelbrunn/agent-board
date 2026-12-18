import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { parseBoardConfig } from "../src/boardConfig";
import { parseBoardConfigYaml } from "../src/boardConfigYaml";
import {
    applySetupOptions,
    isSafeRepoPath,
    planSetupFiles,
    presetManifestSchema,
    type RepoDetectionFacts,
    type RepoSetupOptions,
    skillsLockSchema,
} from "../src/repoSetup";
import {
    appendTitledSection,
    extractBoardModeSection,
    insertBoardModeSection,
    locateBoardModeSection,
    mergeClaudeSettings,
} from "../src/repoSetupMerge";
import {
    buildSetupBoardYaml,
    parsePresetManifest,
    readSetupFormDefaults,
    renderSetupBoardYaml,
} from "../src/repoSetupYaml";

const MIN_PRESET_FILES = 30;
const LOCKED_SKILLS = 20;
const PRESET_SKILLS = 25;
const MAX_LOOPS = 4;

const fixture = (name: string) =>
    readFileSync(resolve(__dirname, "fixtures/preset", name), "utf8");

const manifest = presetManifestSchema.parse(parse(fixture("manifest.yml")));
const lock = skillsLockSchema.parse(JSON.parse(fixture("preset-lock.json")));
const template = parse(fixture("board.yml"));

const options: RepoSetupOptions = {
    name: "loja",
    baseBranch: "main",
    branchPattern: "feat/{slug}",
    backlogSource: "specs",
    specAuthoring: true,
    adapt: false,
    install: "pnpm install --frozen-lockfile",
    stages: ["analyze", "develop", "review", "test", "pr"].map((key) => ({
        key: key as RepoSetupOptions["stages"][number]["key"],
        enabled: true,
        model: "sonnet",
        effort: "medium",
    })),
    planApproval: "optional",
    maxReworkLoops: 2,
};

const emptyFacts: RepoDetectionFacts = {
    existing: [],
    commandSections: {},
    titled: [],
    skills: [],
};

const pathsOf = (items: ReturnType<typeof planSetupFiles>) =>
    items.flatMap((item) => (item.kind === "file" ? item.path : []));

describe("preset schemas", () => {
    it("accept the v1.0.0 manifest and lock", () => {
        expect(manifest.files.length).toBeGreaterThan(MIN_PRESET_FILES);
        expect(Object.keys(lock.skills)).toHaveLength(LOCKED_SKILLS);
    });

    it("refuse a destination that escapes the repository", () => {
        expect(isSafeRepoPath(".claude/../.git/config")).toBe(false);
        expect(isSafeRepoPath("/etc/passwd")).toBe(false);
        expect(isSafeRepoPath("package.json")).toBe(false);
        expect(isSafeRepoPath("CLAUDE.md")).toBe(true);
        expect(
            parsePresetManifest(
                "version: 1\nname: x\npipeline: []\nfiles:\n  - { from: a, to: ../x, mode: create }\nskills: { own: [], lock: l.json }\n"
            ).ok
        ).toBe(false);
    });
});

describe("planSetupFiles", () => {
    it("drops entries of a disabled stage and of the other backlog source", () => {
        const noTest = {
            ...options,
            backlogSource: "manual" as const,
            stages: options.stages.map((stage) => ({
                ...stage,
                enabled: stage.key !== "test",
            })),
        };

        const paths = pathsOf(
            planSetupFiles({
                manifest,
                lock,
                detection: emptyFacts,
                options: noTest,
                choices: {},
            })
        );

        expect(paths).not.toContain(".claude/agents/analista-qa.md");
        expect(paths).not.toContain(".claude/commands/spec.md");
        expect(paths).toContain(".claude/agents/desenvolvedor.md");
    });

    it("keeps what exists by default, replaces on choice and leaves commands to the section", () => {
        const detection: RepoDetectionFacts = {
            existing: [
                ".claude/rules/code-comments.md",
                ".claude/commands/review.md",
                ".claude/commands/test.md",
                ".claude/commands/develop.md",
                "CLAUDE.md",
            ],
            commandSections: {
                ".claude/commands/review.md": "marked",
                ".claude/commands/test.md": "unmarked",
                ".claude/commands/develop.md": "absent",
            },
            titled: [],
            skills: ["write-tests", "caveman"],
        };

        const plan = planSetupFiles({
            manifest,
            lock,
            detection,
            options,
            choices: { ".claude/rules/code-comments.md": "preset" },
        });
        const status = (path: string) =>
            plan.find((item) => item.kind === "file" && item.path === path);
        const skill = (name: string) =>
            plan.find((item) => item.kind === "skill" && item.name === name);

        expect(status(".claude/rules/code-comments.md")).toMatchObject({
            status: "replaced",
            choosable: true,
        });
        expect(status(".claude/commands/review.md")).toMatchObject({
            status: "existing",
            choosable: false,
        });
        expect(status(".claude/commands/test.md")?.kind).toBe("file");
        expect(status(".claude/commands/test.md")).toMatchObject({
            status: "divergent",
        });
        expect(status(".claude/commands/develop.md")).toMatchObject({
            status: "section",
        });
        expect(status("CLAUDE.md")).toMatchObject({ status: "section" });
        expect(skill("write-tests")).toMatchObject({ status: "existing" });
        expect(skill("caveman")).toMatchObject({ status: "existing" });
        expect(skill("humanizer")).toMatchObject({ status: "new" });
    });

    it("marks adaptable files as adapted only when the adaptation is on", () => {
        const adaptOn = planSetupFiles({
            manifest,
            lock,
            detection: emptyFacts,
            options: { ...options, adapt: true },
            choices: {},
        });

        expect(
            adaptOn.find(
                (item) =>
                    item.kind === "file" &&
                    item.path === ".claude/agents/desenvolvedor.md"
            )
        ).toMatchObject({ status: "adapted" });
    });

    it("lists the 25 skills of the preset", () => {
        const skills = planSetupFiles({
            manifest,
            lock,
            detection: emptyFacts,
            options,
            choices: {},
        }).filter((item) => item.kind === "skill");

        expect(skills).toHaveLength(PRESET_SKILLS);
    });
});

describe("applySetupOptions", () => {
    it("generates a board.yml the board accepts, with the tag at the top", () => {
        const config = applySetupOptions(template, options);
        const text = renderSetupBoardYaml(config, "generic/v1.0.0");

        expect(
            text.startsWith(
                "# Gerado pelo agent-board com o preset generic/v1.0.0."
            )
        ).toBe(true);
        const parsed = parseBoardConfigYaml(text);
        expect(parsed.ok).toBe(true);
        expect(parsed.ok && parsed.config.name).toBe("loja");
        expect(parsed.ok && parsed.config.environment.install).toBe(
            "pnpm install --frozen-lockfile"
        );
    });

    it("removes a disabled stage and the rework that pointed at it", () => {
        const config = applySetupOptions(template, {
            ...options,
            stages: options.stages.map((stage) => ({
                ...stage,
                enabled: stage.key !== "develop",
            })),
        });

        const stages = config.stages as { key: string; onRework?: string }[];
        expect(stages.map((stage) => stage.key)).not.toContain("develop");
        expect(stages.some((stage) => stage.onRework === "develop")).toBe(
            false
        );
        expect(parseBoardConfig(config).success).toBe(true);
    });

    it("drops specAuthoring with the manual backlog and applies approval and loops", () => {
        const config = applySetupOptions(template, {
            ...options,
            backlogSource: "manual",
            planApproval: "required",
            maxReworkLoops: MAX_LOOPS,
            install: null,
        });

        expect(config.specAuthoring).toBeUndefined();
        const parsed = parseBoardConfig(config);
        expect(parsed.success && parsed.data.stages[0]?.approval).toBe(
            "required"
        );
        expect(parsed.success && parsed.data.limits.maxReworkLoops).toBe(
            MAX_LOOPS
        );
        expect(
            parsed.success && parsed.data.environment.install
        ).toBeUndefined();
    });
});

describe("repoSetupMerge", () => {
    const preset = [
        "# Cmd",
        "",
        "<!-- board-mode:start -->",
        "## Modo board",
        "x",
        "<!-- board-mode:end -->",
        "",
        "## Passos",
    ].join("\n");

    it("classifies the Modo board section", () => {
        expect(locateBoardModeSection(preset)).toBe("marked");
        expect(
            locateBoardModeSection("<!-- board-mode:start -->\n## Modo board")
        ).toBe("unterminated");
        expect(locateBoardModeSection("## Modo board\ntexto")).toBe("unmarked");
        expect(locateBoardModeSection("# Cmd\n## Passos")).toBe("absent");
    });

    it("inserts the preset block before the first second-level heading", () => {
        const section = extractBoardModeSection(preset) ?? "";

        const merged = insertBoardModeSection(
            "# Meu\n\nintro\n\n## Meus passos\n1",
            section
        );

        expect(merged.indexOf("board-mode:start")).toBeLessThan(
            merged.indexOf("## Meus passos")
        );
        expect(merged).toContain("intro");
        expect(insertBoardModeSection("# So titulo", section)).toBe(
            `# So titulo\n\n${section}\n`
        );
    });

    it("appends a titled section to CLAUDE.md only once", () => {
        const once = appendTitledSection(
            "# Proj",
            "## Pipeline de agentes\nx",
            "## Pipeline de agentes"
        );

        expect(once).toContain("## Pipeline de agentes");
        expect(
            appendTitledSection(
                once,
                "## Pipeline de agentes\nx",
                "## Pipeline de agentes"
            )
        ).toBe(once);
    });

    it("merges settings without duplicating the allow list or the hook", () => {
        const presetText = fixture("settings.json");
        const mine = JSON.stringify({
            permissions: { allow: ["Bash(ls:*)", "Bash(git status:*)"] },
        });

        const first = mergeClaudeSettings(mine, presetText);
        const second = mergeClaudeSettings(first.text, presetText);
        const merged = JSON.parse(second.text);

        expect(merged.permissions.allow).toContain("Bash(ls:*)");
        expect(
            merged.permissions.allow.filter(
                (item: string) => item === "Bash(git status:*)"
            )
        ).toHaveLength(1);
        expect(merged.hooks.PreToolUse).toHaveLength(1);
        expect(second.text).toBe(first.text);
    });

    it("keeps invalid JSON and flags it divergent", () => {
        expect(mergeClaudeSettings("{oops", fixture("settings.json"))).toEqual({
            text: "{oops",
            divergent: true,
        });
    });
});

describe("readSetupFormDefaults", () => {
    const base = {
        name: "loja",
        baseBranch: "trunk",
        install: "npm ci",
        adapt: true,
    };

    it("fills the form from the preset model and labels each stage", () => {
        const defaults = readSetupFormDefaults(fixture("board.yml"), base);

        expect(defaults?.options.baseBranch).toBe("trunk");
        expect(defaults?.options.adapt).toBe(true);
        expect(defaults?.options.stages.map((stage) => stage.key)).toEqual(
            defaults?.stages.map((stage) => stage.key)
        );
        expect(defaults?.stages.every((stage) => stage.column !== "")).toBe(
            true
        );
    });

    it("produces options the generated board.yml accepts", () => {
        const defaults = readSetupFormDefaults(fixture("board.yml"), base);
        const built = buildSetupBoardYaml(
            fixture("board.yml"),
            // biome-ignore lint/style/noNonNullAssertion: fixture always has stages
            defaults!.options,
            "generic/v1.0.0"
        );

        expect(built.ok).toBe(true);
    });

    it("returns null for a model without stages or with broken YAML", () => {
        expect(readSetupFormDefaults("name: x\n", base)).toBeNull();
        expect(readSetupFormDefaults("a: [", base)).toBeNull();
    });
});
