import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuditAgentContext } from "@/(shared)/lib/agent-contract/agent-context";
import { runFixture } from "./runnerFixtures";

const { completeMock } = vi.hoisted(() => ({ completeMock: vi.fn() }));

vi.mock("@/(shared)/repositories/card.repository", () => ({
    cardRepository: {},
}));
vi.mock("@/(shared)/lib/repo-setup/setup-adaptation", () => ({
    completeRepoSetupRun: vi.fn(),
}));
vi.mock("@/(shared)/repositories/repo-setup.repository", () => ({
    repoSetupRepository: {},
}));
vi.mock("server-only", () => ({}));
vi.mock("@/(shared)/lib/orchestrator/orchestrator", () => ({
    completeRun: vi.fn(),
    completeDiscoveryRun: vi.fn(),
    completeBacklogAuditRun: (...args: unknown[]) => completeMock(...args),
}));
vi.mock("@/(shared)/lib/runner/usage-hold", () => ({
    holdRunnersOnUsageLimit: () => Promise.resolve({ endReason: "agent" }),
}));
vi.mock("@/(shared)/lib/discovery/discovery-proposals", () => ({
    addDiscoveryProposal: vi.fn(),
}));
vi.mock("@/(shared)/repositories/discovery.repository", () => ({
    discoveryRepository: {},
}));
vi.mock("@/(shared)/repositories/card-event.repository", () => ({
    cardEventRepository: {},
}));
vi.mock("@/(shared)/repositories/board-member.repository", () => ({
    boardMemberRepository: {},
}));
vi.mock("@/(shared)/repositories/run.repository", () => ({
    runRepository: {},
}));
vi.mock("@/(shared)/lib/github/github-client", () => ({
    getGithubClient: () => null,
}));
vi.mock("@/(shared)/lib/storage", () => ({
    isStorageConfigured: () => false,
    readObject: vi.fn(),
}));

const { callAgentTool } = await import(
    "@/(shared)/lib/agent-contract/agent-tools"
);

const NOW = new Date("2026-12-07T12:00:00.000Z");

const run = runFixture({
    id: "r1",
    kind: "audit",
    auditId: "a1",
    cardId: "",
    slug: "",
    stageKey: "spec",
    command: "/spec",
});

const ctx = (
    overrides: Partial<AuditAgentContext> = {}
): AuditAgentContext => ({
    kind: "audit",
    run,
    board: { id: "b1" } as AuditAgentContext["board"],
    audit: {} as AuditAgentContext["audit"],
    now: NOW,
    ...overrides,
});

const complete = (input: Record<string, unknown> = {}) => ({
    cardId: "a1",
    stage: "spec",
    outcome: "success",
    summary: "## Relatório",
    ...input,
});

beforeEach(() => {
    completeMock.mockReset();
    completeMock.mockResolvedValue({ ignored: false });
});

describe("agent tools of an audit run", () => {
    it("ends the audit with the report on complete_stage", async () => {
        const outcome = await callAgentTool(
            "complete_stage",
            complete(),
            ctx()
        );

        expect(outcome).toEqual({ ok: true, data: { ignored: false } });
        expect(completeMock).toHaveBeenCalledWith(
            expect.objectContaining({
                runId: "r1",
                outcome: "success",
                summary: "## Relatório",
            })
        );
    });

    it.each(["get_card", "get_discovery"])(
        "answers 501 to %s, which talk about a card",
        async (tool) => {
            const outcome = await callAgentTool(
                tool,
                { cardId: "a1", discoveryId: "a1" },
                ctx()
            );

            expect(outcome).toMatchObject({
                ok: false,
                code: "AGENT_TOOL_NOT_AVAILABLE",
                status: 501,
            });
        }
    );

    it("refuses another audit id and another stage", async () => {
        expect(
            await callAgentTool(
                "complete_stage",
                complete({ cardId: "a2" }),
                ctx()
            )
        ).toMatchObject({
            ok: false,
            code: "AGENT_CARD_MISMATCH",
            status: 403,
        });
        expect(
            await callAgentTool(
                "complete_stage",
                complete({ stage: "develop" }),
                ctx()
            )
        ).toMatchObject({
            ok: false,
            code: "AGENT_STAGE_MISMATCH",
            status: 403,
        });
        expect(completeMock).not.toHaveBeenCalled();
    });

    it("answers ignored, changing nothing, when the run already closed", async () => {
        const outcome = await callAgentTool(
            "complete_stage",
            complete(),
            ctx({ run: { ...run, active: false } })
        );

        expect(outcome).toEqual({ ok: true, data: { ignored: true } });
        expect(completeMock).not.toHaveBeenCalled();
    });
});
