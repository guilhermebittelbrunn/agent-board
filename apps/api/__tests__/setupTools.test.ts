import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SetupAgentContext } from "@/(shared)/lib/agent-contract/agent-context";
import { runFixture } from "./runnerFixtures";

const { completeMock } = vi.hoisted(() => ({ completeMock: vi.fn() }));

vi.mock("@/(shared)/repositories/card.repository", () => ({
    cardRepository: {},
}));
vi.mock("server-only", () => ({}));
vi.mock("@/(shared)/lib/repo-setup/setup-adaptation", () => ({
    completeRepoSetupRun: (...args: unknown[]) => completeMock(...args),
}));
vi.mock("@/(shared)/lib/orchestrator/orchestrator", () => ({
    completeRun: vi.fn(),
    completeDiscoveryRun: vi.fn(),
    completeBacklogAuditRun: vi.fn(),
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

const NOW = new Date("2026-12-17T12:00:00.000Z");

const run = runFixture({
    id: "r1",
    kind: "setup",
    setupId: "acme--loja",
    boardId: "",
    cardId: "",
    slug: "",
    stageKey: "adapt",
    command: "/adapt-pipeline",
});

const ctx = (
    overrides: Partial<SetupAgentContext> = {}
): SetupAgentContext => ({
    kind: "setup",
    run,
    setup: {} as SetupAgentContext["setup"],
    now: NOW,
    ...overrides,
});

const complete = (input: Record<string, unknown> = {}) => ({
    cardId: "acme--loja",
    stage: "adapt",
    outcome: "success",
    summary: "## Adaptação",
    ...input,
});

beforeEach(() => {
    completeMock.mockReset();
    completeMock.mockResolvedValue({ ignored: false });
});

describe("agent tools of a setup run", () => {
    it("ends the adaptation on complete_stage", async () => {
        const result = await callAgentTool("complete_stage", complete(), ctx());

        expect(result).toEqual({ ok: true, data: { ignored: false } });
        expect(completeMock).toHaveBeenCalledWith({
            runId: "r1",
            outcome: "success",
            endReason: "agent",
            now: NOW,
        });
    });

    it("passes a failed outcome through, so the setup fails", async () => {
        await callAgentTool(
            "complete_stage",
            complete({ outcome: "failed" }),
            ctx()
        );

        expect(completeMock).toHaveBeenCalledWith(
            expect.objectContaining({ outcome: "failed" })
        );
    });

    it("accepts post_update without writing anywhere", async () => {
        const result = await callAgentTool(
            "post_update",
            { cardId: "acme--loja", stage: "adapt", markdown: "andamento" },
            ctx()
        );

        expect(result).toEqual({ ok: true, data: { ignored: true } });
        expect(completeMock).not.toHaveBeenCalled();
    });

    it("refuses every other tool, get_card included", async () => {
        const result = await callAgentTool(
            "get_card",
            { cardId: "acme--loja" },
            ctx()
        );

        expect(result).toMatchObject({
            ok: false,
            code: "AGENT_TOOL_NOT_AVAILABLE",
        });
        expect(completeMock).not.toHaveBeenCalled();
    });

    it("refuses another setup id or stage", async () => {
        expect(
            await callAgentTool(
                "complete_stage",
                complete({ cardId: "other--repo" }),
                ctx()
            )
        ).toMatchObject({ ok: false, code: "AGENT_CARD_MISMATCH" });
        expect(
            await callAgentTool(
                "complete_stage",
                complete({ stage: "develop" }),
                ctx()
            )
        ).toMatchObject({ ok: false, code: "AGENT_STAGE_MISMATCH" });
        expect(completeMock).not.toHaveBeenCalled();
    });

    it("repeats a result of a closed run harmlessly", async () => {
        const result = await callAgentTool(
            "complete_stage",
            complete(),
            ctx({ run: { ...run, active: false } })
        );

        expect(result).toEqual({ ok: true, data: { ignored: true } });
        expect(completeMock).not.toHaveBeenCalled();
    });
});
