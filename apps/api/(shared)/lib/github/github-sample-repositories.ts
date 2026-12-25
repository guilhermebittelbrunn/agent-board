import {
    BACKLOG_AUDIT_MARKER,
    type GithubRepoRole,
} from "@repo/kanban-contract";

export const SAMPLE_INSTALLATION_ID = 1;
export const SAMPLE_OWNER = "agent-board-demo";
export const BOARD_CONFIG_PATH = ".kanban/board.yml";

/**
 * Repository permission the emulator answers for these logins, on every sample
 * repository. Any other login is admin, so whoever runs the seed can import a board.
 */
export const SAMPLE_COLLABORATOR_ROLES: Readonly<
    Record<string, GithubRepoRole>
> = {
    "qa-maintainer": "maintain",
    "qa-writer": "write",
    "qa-reader": "read",
    "qa-outsider": "none",
};

const VALID_BOARD_YML = `version: 1
name: sample-app

baseBranch: main
protectedBranches: [main, master, production, production-backup]
branchPattern: feat/{slug}

backlog:
  source: specs
  index: specs/BACKLOG.md
  readyStatus: approved

featuresDir: docs/features

stages:
  - key: analyze
    column: Análise
    command: /analyze
    agent: planejador-tarefa
    model: opus
    effort: high
    approval: optional
  - key: develop
    column: Executando
    command: /develop
    agent: desenvolvedor
    model: sonnet
    effort: medium
  - key: review
    column: Revisando
    command: /review
    agent: revisor-codigo
    model: opus
    effort: high
    onRework: develop
  - key: test
    column: Testando
    command: /test
    agent: analista-qa
    model: sonnet
    effort: medium
    onRework: develop
  - key: pr
    column: Aguardando PR
    command: /observe
    agent: observador-tarefa
    model: haiku
    effort: low
    onPrComment: /mediate
    onConflict: /resolve-conflicts
    onChecksFailed: /fix-checks
    pullRequest:
      draft: true
      mergeMethod: merge

limits:
  maxReworkLoops: 2
  maxTurnsPerStage: 200
  maxPrCommentRunsPerHour: 3
`;

const INVALID_BOARD_YML = `version: 1
name: invalid-config

baseBranch: main
protectedBranches: [main]
branchPattern: feat/{slug}

stages:
  - key: analyze
    column: Análise
    command: /analyze
  - key: develop
    column: Executando
    command: /develop
  - key: review
    column: Revisando
    command: /review
    onRework: deploy
`;

export const SAMPLE_BACKLOG_INDEX_PATH = "specs/BACKLOG.md";

const SAMPLE_BACKLOG_INDEX = `# Backlog

Contract and frontmatter: [README](README.md).

| # | spec | what |
|---|------|------|
| 1 | [\`search-cards\`](features/search-cards.md) | Search the board by text |
| 2 | [\`slack-alerts\`](features/slack-alerts.md) | Slack alerts |
| 3 | [\`keyboard-shortcuts\`](features/keyboard-shortcuts.md) | Keyboard shortcuts |
| 4 | [\`legacy-export\`](features/legacy-export.md) | Legacy export |
| 5 | [\`broken-frontmatter\`](features/broken-frontmatter.md) | A spec missing its status |
| 6 | [\`dark-theme\`](features/dark-theme.md) | Dark theme |
| 7 | [\`yaml-broken\`](features/yaml-broken.md) | A spec whose YAML does not open |
| 8 | [\`cycle-alerts\`](features/cycle-alerts.md) | Alerts that wait for Slack alerts |
| 9 | [\`ghost-dependent\`](features/ghost-dependent.md) | A spec that depends on one outside the index |
| 10 | [\`legacy-sync\`](features/legacy-sync.md) | A deferred spec |
| 11 | [\`offline-mode\`](features/offline-mode.md) | Offline mode |
| 12 | [\`search-history\`](features/search-history.md) | Search history, after search |
| 13 | [\`fork-cleanup\`](features/fork-cleanup.md) | A link left behind after delivery |

## Delivered

- [\`fork-cleanup\`](../docs/features/fork-cleanup/spec.md)
`;

const SEARCH_CARDS_SPEC = `---
id: search-cards
title: Busca por texto nos cards
status: approved
contends_on: ["apps/app/board/Board.tsx"]
---

# Busca por texto nos cards

Quem usa o board quer achar um card pelo título ou pela branch sem rolar as colunas.

## Corte

| Item | Entra |
|------|-------|
| Busca pelo título | sim |
| Busca pela branch | sim |
| Filtros salvos | não |

- [x] Campo de busca no topo do quadro
- [ ] Atalho \`/\` para focar a busca

Exemplo de consulta: \`title & branch\`.

\`\`\`ts
const matches = cards.filter((card) => card.title.includes(query));
\`\`\`

Veja também [os atalhos](keyboard-shortcuts.md), [a documentação do GitHub](https://docs.github.com/) e
[um link que não deve virar link](javascript:alert(1)).

<script>alert("spec")</script>

![Esboço da busca](assets/search.png)
`;

const SLACK_ALERTS_SPEC = `---
id: slack-alerts
title: Avisos no Slack quando um card espera você
status: proposed
---

# Avisos no Slack

Ainda em triagem.
`;

const KEYBOARD_SHORTCUTS_SPEC = `---
id: keyboard-shortcuts
status: approved
contends_on: ["./apps/app/board/Board.tsx"]
---

# Atalhos de teclado no quadro

Mover cards e abrir o detalhe sem o mouse.
`;

const BROKEN_FRONTMATTER_SPEC = `---
id: broken-frontmatter
title: Spec sem status
---

# Spec sem status
`;

const DARK_THEME_SPEC = `---
id: dark-theme
title: Tema escuro
status: approved
---

# Tema escuro

O quadro segue o tema do sistema.
`;

const YAML_BROKEN_SPEC = `---
id: yaml-broken
status: proposed
title: "Spec com YAML quebrado
---

# Spec com YAML quebrado
`;

const CYCLE_ALERTS_SPEC = `---
id: cycle-alerts
title: Avisos de ciclo
status: proposed
depends_on: [slack-alerts]
---

# Avisos de ciclo

Espera os avisos no Slack.
`;

const GHOST_DEPENDENT_SPEC = `---
id: ghost-dependent
title: Depende de uma spec fora do índice
status: proposed
depends_on: [ghost-spec]
---

# Depende de uma spec fora do índice
`;

const LEGACY_SYNC_SPEC = `---
id: legacy-sync
title: Sincronização legada
status: deferred
---

# Sincronização legada

Adiada.
`;

const OFFLINE_MODE_SPEC = `---
id: offline-mode
title: Modo offline
status: deferred
---

# Modo offline

Adiada até o board ter uso fora da rede local.
`;

const SEARCH_HISTORY_SPEC = `---
id: search-history
title: Histórico de buscas
status: approved
depends_on: [search-cards]
---

# Histórico de buscas

Guarda as últimas buscas. Espera a busca por texto.
`;

const RELEASE_NOTES_SPEC = `---
id: release-notes
title: Notas de versão
status: proposed
---

# Notas de versão

Ainda fora da fila do índice.
`;

const SPECS_README = `# Specs

Cada spec é um arquivo em \`features/\` com frontmatter \`id\`, \`title\` e \`status\`.
`;

const FORK_CLEANUP_SPEC = `---
id: fork-cleanup
title: Enxugar o fork do boilerplate
status: done
---

# Enxugar o fork do boilerplate

Entregue.
`;

/**
 * The backlog of `sample-app`: three ready specs (two change the same file), one still
 * proposed, one delivered (also linked by its old path), one the index does not list, a
 * README without frontmatter, a link to a file that does not exist, two specs whose
 * frontmatter does not open, two deferred ones and three that wait on a dependency, so a
 * sync exercises every outcome.
 */
export const SAMPLE_BACKLOG_FILES: Readonly<Record<string, string>> = {
    [SAMPLE_BACKLOG_INDEX_PATH]: SAMPLE_BACKLOG_INDEX,
    "specs/README.md": SPECS_README,
    "specs/features/search-cards.md": SEARCH_CARDS_SPEC,
    "specs/features/slack-alerts.md": SLACK_ALERTS_SPEC,
    "specs/features/keyboard-shortcuts.md": KEYBOARD_SHORTCUTS_SPEC,
    "specs/features/broken-frontmatter.md": BROKEN_FRONTMATTER_SPEC,
    "specs/features/dark-theme.md": DARK_THEME_SPEC,
    "specs/features/yaml-broken.md": YAML_BROKEN_SPEC,
    "specs/features/cycle-alerts.md": CYCLE_ALERTS_SPEC,
    "specs/features/ghost-dependent.md": GHOST_DEPENDENT_SPEC,
    "specs/features/legacy-sync.md": LEGACY_SYNC_SPEC,
    "specs/features/offline-mode.md": OFFLINE_MODE_SPEC,
    "specs/features/search-history.md": SEARCH_HISTORY_SPEC,
    "specs/features/release-notes.md": RELEASE_NOTES_SPEC,
    "docs/features/fork-cleanup/spec.md": FORK_CLEANUP_SPEC,
};

/**
 * The object each YAML above parses into, before the schema defaults. Kept next to the
 * text so a change to one without the other fails the test that parses the YAML and
 * compares it with these objects.
 */
export const SAMPLE_BOARD_CONFIGS = {
    valid: {
        version: 1,
        name: "sample-app",
        baseBranch: "main",
        protectedBranches: [
            "main",
            "master",
            "production",
            "production-backup",
        ],
        branchPattern: "feat/{slug}",
        backlog: {
            source: "specs",
            index: "specs/BACKLOG.md",
            readyStatus: "approved",
        },
        featuresDir: "docs/features",
        stages: [
            {
                key: "analyze",
                column: "Análise",
                command: "/analyze",
                agent: "planejador-tarefa",
                model: "opus",
                effort: "high",
                approval: "optional",
            },
            {
                key: "develop",
                column: "Executando",
                command: "/develop",
                agent: "desenvolvedor",
                model: "sonnet",
                effort: "medium",
            },
            {
                key: "review",
                column: "Revisando",
                command: "/review",
                agent: "revisor-codigo",
                model: "opus",
                effort: "high",
                onRework: "develop",
            },
            {
                key: "test",
                column: "Testando",
                command: "/test",
                agent: "analista-qa",
                model: "sonnet",
                effort: "medium",
                onRework: "develop",
            },
            {
                key: "pr",
                column: "Aguardando PR",
                command: "/observe",
                agent: "observador-tarefa",
                model: "haiku",
                effort: "low",
                onPrComment: "/mediate",
                onConflict: "/resolve-conflicts",
                onChecksFailed: "/fix-checks",
                pullRequest: {
                    draft: true,
                    mergeMethod: "merge",
                    autoResolveConflicts: true,
                },
            },
        ],
        limits: {
            maxReworkLoops: 2,
            maxTurnsPerStage: 200,
            maxPrCommentRunsPerHour: 3,
            maxCheckFixRunsPerPr: 2,
        },
    },
    invalid: {
        version: 1,
        name: "invalid-config",
        baseBranch: "main",
        protectedBranches: ["main"],
        branchPattern: "feat/{slug}",
        stages: [
            { key: "analyze", column: "Análise", command: "/analyze" },
            { key: "develop", column: "Executando", command: "/develop" },
            {
                key: "review",
                column: "Revisando",
                command: "/review",
                onRework: "deploy",
            },
        ],
    },
} as const;

export type SampleRepository = {
    name: string;
    defaultBranch: string;
    private: boolean;
    files: Record<string, string>;
};

export const SAMPLE_REPOSITORIES: readonly SampleRepository[] = [
    {
        name: "sample-app",
        defaultBranch: "main",
        private: false,
        files: {
            [BOARD_CONFIG_PATH]: VALID_BOARD_YML,
            ".claude/commands/spec.md": `# /spec\n\n${BACKLOG_AUDIT_MARKER}\n`,
            ...SAMPLE_BACKLOG_FILES,
        },
    },
    {
        name: "invalid-config",
        defaultBranch: "main",
        private: true,
        files: { [BOARD_CONFIG_PATH]: INVALID_BOARD_YML },
    },
    {
        name: "no-kanban",
        defaultBranch: "main",
        private: false,
        files: {},
    },
];
