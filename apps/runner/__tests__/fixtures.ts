import type { RunnerJob } from "@repo/kanban-contract";

export const SECRET_LENGTH = 43;
export const SECRET = "S".repeat(SECRET_LENGTH);
const STAGE_TIMEOUT_MS = 2_700_000;

export const jobFixture = (overrides: Partial<RunnerJob> = {}): RunnerJob => ({
    runId: "run1",
    kind: "card",
    boardId: "agent-board-demo--sample-app",
    cardId: "agent-board-demo--sample-app__search-cards",
    slug: "search-cards",
    stageKey: "analyze",
    command: "/analyze",
    agent: "planejador-tarefa",
    model: "opus",
    effort: "high",
    maxTurns: 200,
    branch: "feat/search-cards",
    repository: {
        owner: "agent-board-demo",
        name: "sample-app",
        baseBranch: "main",
    },
    protectedBranches: ["main", "master", "production", "production-backup"],
    install: null,
    deadlineAt: new Date(Date.now() + STAGE_TIMEOUT_MS).toISOString(),
    runToken: `kbr_run1_${SECRET}`,
    cycleId: null,
    discovery: null,
    sandbox: { enabled: false, allowedDomains: [] },
    secretScan: { enabled: true },
    ...overrides,
});

export const discoveryJobFixture = (
    overrides: Partial<RunnerJob> = {}
): RunnerJob =>
    jobFixture({
        kind: "discovery",
        cardId: "d1",
        slug: "",
        stageKey: "spec",
        command: "/spec",
        agent: null,
        branch: "discovery/d1",
        discovery: { webSearch: true },
        ...overrides,
    });

export const auditJobFixture = (
    overrides: Partial<RunnerJob> = {}
): RunnerJob =>
    jobFixture({
        kind: "audit",
        cardId: "a1",
        slug: "",
        stageKey: "spec",
        command: "/spec",
        agent: null,
        branch: "specs/backlog-audit-2026-12-07-a1",
        discovery: null,
        ...overrides,
    });

export const setupJobFixture = (
    overrides: Partial<RunnerJob> = {}
): RunnerJob =>
    jobFixture({
        kind: "setup",
        boardId: "",
        cardId: "agent-board-demo--sample-app",
        slug: "",
        stageKey: "adapt",
        command: "/adapt-pipeline",
        agent: null,
        branch: "chore/agent-board-setup",
        discovery: null,
        ...overrides,
    });
