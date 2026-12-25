import type { PresetManifest, SkillsLock } from "@repo/kanban-contract";

/** A small preset for the emulator, so the wizard runs without reaching the real one. */
export const FIXTURE_MANIFEST: PresetManifest = {
    version: 1,
    name: "fixture",
    pipeline: ["analyze", "develop"],
    files: [
        { from: ".kanban/board.yml", to: ".kanban/board.yml", mode: "create" },
        {
            from: ".claude/rules/board-mode.md",
            to: ".claude/rules/board-mode.md",
            mode: "create",
        },
        {
            from: ".claude/commands/analyze.md",
            to: ".claude/commands/analyze.md",
            mode: "adapt",
            when: { stage: "analyze" },
        },
        {
            from: "CLAUDE.pipeline.md",
            to: "CLAUDE.md",
            mode: "section",
            title: "## Pipeline de agentes",
        },
    ],
    skills: {
        own: [{ name: "write-tests", mode: "adapt" }],
        lock: "skills-lock.json",
    },
};

export const FIXTURE_LOCK: SkillsLock = {
    version: 1,
    skills: {
        caveman: {
            group: "base",
            repo: "juliusbrussee/caveman",
            commit: "8909f6af8806897cbb8330c11028eee168ad7cc7",
            path: "skills/caveman",
        },
    },
};

export const FIXTURE_BOARD_TEMPLATE = `version: 1
name: CHANGE-ME
baseBranch: main
branchPattern: feat/{slug}
backlog:
  source: specs
stages:
  - key: analyze
    column: Análise
    command: /analyze
    model: opus
    effort: high
    approval: optional
  - key: develop
    column: Executando
    command: /develop
    model: sonnet
    effort: medium
  - key: pr
    column: Aguardando PR
    command: /observe
    model: haiku
    effort: low
    pullRequest:
      draft: true
specAuthoring:
  command: /spec
environment:
  install: CHANGE-ME
  setupScript: .kanban/setup.sh
`;

export const FIXTURE_FILES: Record<string, string> = {
    ".kanban/board.yml": FIXTURE_BOARD_TEMPLATE,
    ".claude/rules/board-mode.md": "# Modo board\n",
    ".claude/commands/analyze.md":
        "# Analyze\n\n<!-- board-mode:start -->\nModo board.\n<!-- board-mode:end -->\n\n## Passos\n",
    "CLAUDE.pipeline.md": "## Pipeline de agentes\n\nUse `caveman` no chat.\n",
    "skills/write-tests/SKILL.md": "---\nname: write-tests\n---\nTests.\n",
};

export const FIXTURE_LOCKED_SKILL_FILES: Record<string, string> = {
    "SKILL.md": "---\nname: caveman\n---\nCompressed.\n",
};
