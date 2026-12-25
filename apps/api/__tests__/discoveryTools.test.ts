import type { ProposeSpecInput } from "@repo/kanban-contract";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
    AgentContext,
    DiscoveryAgentContext,
} from "@/(shared)/lib/agent-contract/agent-context";
import { runFixture } from "./runnerFixtures";

const { fake, completeMock } = await vi.hoisted(async () => {
    const { createFakeFirestore } = await import("./fakeFirestore");
    return { fake: createFakeFirestore(), completeMock: vi.fn() };
});

vi.mock("@/(shared)/lib/repo-setup/setup-adaptation", () => ({
    completeRepoSetupRun: vi.fn(),
}));
vi.mock("@/(shared)/repositories/repo-setup.repository", () => ({
    repoSetupRepository: {},
}));
vi.mock("@/(shared)/infra/database", () => ({ default: fake.db }));
vi.mock("server-only", () => ({}));
vi.mock("@/(shared)/lib/orchestrator/orchestrator", () => ({
    completeRun: vi.fn(),
    completeDiscoveryRun: (...args: unknown[]) => completeMock(...args),
}));
vi.mock("@/(shared)/lib/github/github-client", () => ({
    getGithubClient: () => null,
}));
vi.mock("@/(shared)/lib/storage", () => ({
    isStorageConfigured: () => false,
    readObject: vi.fn(),
}));
vi.mock("@/(shared)/repositories/card-event.repository", () => ({
    cardEventRepository: { appendAgentEvent: vi.fn() },
}));

const { callAgentTool } = await import(
    "@/(shared)/lib/agent-contract/agent-tools"
);
const { discoveryRepository } = await import(
    "@/(shared)/repositories/discovery.repository"
);

const SHA_LENGTH = 40;
const BOARD_ID = "b1";
const NOW = new Date("2026-11-30T12:00:00.000Z");

const run = runFixture({
    id: "r1",
    kind: "discovery",
    discoveryId: "d1",
    cardId: "",
    slug: "",
    stageKey: "spec",
    command: "/spec",
    branch: "discovery/d1",
});

const board = {
    id: BOARD_ID,
    repository: { owner: "o", name: "n" },
    config: { baseBranch: "main" },
} as unknown as DiscoveryAgentContext["board"];

const seedDiscovery = (
    id: string,
    extra: Record<string, unknown> = {}
): void => {
    fake.seed(`discovery/${id}`, {
        boardId: BOARD_ID,
        status: "running",
        endReason: null,
        sources: ["code", "backlog"],
        focus: "balanced",
        context: "",
        count: 2,
        requestedBy: { userId: "u1", login: "octo" },
        runId: "r1",
        activeRunId: "r1",
        summary: null,
        proposals: [],
        createdAt: NOW,
        startedAt: NOW,
        finishedAt: null,
        updatedAt: NOW,
        deletedAt: null,
        ...extra,
    });
};

const storedProposal = (
    slug: string,
    title: string,
    status: "pending" | "accepted" | "discarded",
    reason: string | null = null
) => ({
    id: `p-${slug}`,
    slug,
    title,
    summary: "s",
    specMarkdown: "m",
    value: "high",
    effort: "small",
    dependsOn: [],
    evidence: [{ kind: "code", text: "x", ref: null, sources: [] }],
    status,
    discardReason: reason,
    decidedBy: status === "pending" ? null : { userId: "u1", login: "octo" },
    decidedAt: status === "pending" ? null : NOW,
    cardSlug: null,
    proposedAt: NOW,
});

const proposal = (
    overrides: Partial<ProposeSpecInput> = {}
): Record<string, unknown> => ({
    discoveryId: "d1",
    slug: "runner-resume",
    title: "Retomar a etapa quando o runner cai",
    summary: "Resumo",
    specMarkdown: "---\nid: runner-resume\n---",
    value: "high",
    effort: "medium",
    evidence: [{ kind: "code", text: "Ponto do código.", ref: "a.ts:1" }],
    ...overrides,
});

const discoveryCtx = (
    overrides: Partial<DiscoveryAgentContext> = {}
): DiscoveryAgentContext => ({
    kind: "discovery",
    run,
    board,
    discovery: {} as DiscoveryAgentContext["discovery"],
    now: NOW,
    ...overrides,
});

const call = (tool: string, input: unknown, ctx = discoveryCtx()) =>
    callAgentTool(tool, input, ctx);

beforeEach(() => {
    fake.reset();
    completeMock.mockReset();
    completeMock.mockResolvedValue({ ignored: false });
    seedDiscovery("d1");
});

describe("propose_spec in a discovery run", () => {
    it("stores the proposal as pending and answers how many are left", async () => {
        const outcome = await call("propose_spec", proposal());

        expect(outcome).toMatchObject({ ok: true, data: { remaining: 1 } });
        const stored = await discoveryRepository.findById("d1");
        expect(stored?.proposals).toHaveLength(1);
        expect(stored?.proposals[0]).toMatchObject({
            slug: "runner-resume",
            status: "pending",
        });
    });

    it("refuses what exceeds the requested count", async () => {
        await call("propose_spec", proposal());
        await call(
            "propose_spec",
            proposal({ slug: "other-idea", title: "Outra ideia" })
        );

        const outcome = await call(
            "propose_spec",
            proposal({ slug: "third-idea", title: "Terceira ideia" })
        );

        expect(outcome).toMatchObject({
            ok: false,
            code: "AGENT_PROPOSAL_LIMIT_REACHED",
            status: 409,
        });
    });

    it("refuses a proposal that repeats one of the same discovery", async () => {
        await call("propose_spec", proposal());

        const outcome = await call(
            "propose_spec",
            proposal({
                slug: "another-slug",
                title: "RETOMAR a etapa quando o runner cai!",
            })
        );

        expect(outcome).toMatchObject({
            ok: false,
            code: "AGENT_PROPOSAL_REPEATED",
        });
    });

    it("refuses a proposal the board already discarded or accepted in another discovery", async () => {
        seedDiscovery("old", {
            status: "done",
            proposals: [
                storedProposal(
                    "runner-resume",
                    "Outra frase",
                    "discarded",
                    "fora"
                ),
                storedProposal("card-search", "Busca de cards", "accepted"),
            ],
        });

        const discarded = await call("propose_spec", proposal());
        const accepted = await call(
            "propose_spec",
            proposal({ slug: "x-y", title: "Busca de Cards" })
        );

        expect(discarded).toMatchObject({
            ok: false,
            code: "AGENT_PROPOSAL_REPEATED",
        });
        expect(accepted).toMatchObject({
            ok: false,
            code: "AGENT_PROPOSAL_REPEATED",
        });
    });

    it("lets through a title that only a pending proposal of another discovery has", async () => {
        seedDiscovery("old", {
            status: "done",
            proposals: [storedProposal("runner-resume", "Retomar", "pending")],
        });

        const outcome = await call("propose_spec", proposal());

        expect(outcome.ok).toBe(true);
    });

    it("refuses web evidence when the discovery did not search the web", async () => {
        const outcome = await call(
            "propose_spec",
            proposal({
                evidence: [
                    {
                        kind: "web",
                        text: "Fonte de fora.",
                        ref: null,
                        sources: ["https://example.com/a"],
                    },
                ],
            })
        );

        expect(outcome).toMatchObject({
            ok: false,
            code: "AGENT_PROPOSAL_EVIDENCE_NOT_ALLOWED",
            status: 422,
        });
    });

    it("refuses a proposal without evidence as an invalid input", async () => {
        const outcome = await call("propose_spec", proposal({ evidence: [] }));

        expect(outcome).toMatchObject({ ok: false, code: "VALIDATION_FAILED" });
    });

    it("refuses another discovery's id", async () => {
        const outcome = await call(
            "propose_spec",
            proposal({ discoveryId: "d2" })
        );

        expect(outcome).toMatchObject({
            ok: false,
            code: "AGENT_DISCOVERY_MISMATCH",
            status: 403,
        });
    });

    it("refuses after the run closed", async () => {
        const outcome = await call(
            "propose_spec",
            proposal(),
            discoveryCtx({ run: { ...run, active: false } })
        );

        expect(outcome).toMatchObject({
            ok: false,
            code: "AGENT_RUN_CLOSED",
        });
    });
});

describe("get_discovery", () => {
    it("hands the agent the parameters and what the board decided, with the reason", async () => {
        seedDiscovery("d1", {
            proposals: [storedProposal("mine", "Minha", "pending")],
        });
        seedDiscovery("old", {
            status: "done",
            proposals: [
                storedProposal(
                    "multi-language-ui",
                    "Interface em vários idiomas",
                    "discarded",
                    "Fora do escopo"
                ),
                storedProposal("pending-one", "Pendente", "pending"),
            ],
        });

        const stored = await discoveryRepository.findById("d1");
        const outcome = await call(
            "get_discovery",
            { discoveryId: "d1" },
            discoveryCtx({
                discovery: stored as DiscoveryAgentContext["discovery"],
            })
        );

        expect(outcome).toMatchObject({
            ok: true,
            data: {
                discovery: { id: "d1", count: 2, webSearch: false },
                repository: { owner: "o", name: "n", baseBranch: "main" },
                proposed: [{ slug: "mine", title: "Minha" }],
                decided: [
                    {
                        slug: "multi-language-ui",
                        status: "discarded",
                        reason: "Fora do escopo",
                    },
                ],
            },
        });
    });
});

describe("the other tools in a discovery run", () => {
    it.each(["ask", "get_card", "post_update", "attach_artifact"])(
        "%s is not available",
        async (tool) => {
            const outcome = await call(tool, {
                cardId: "d1",
                stage: "spec",
                markdown: "x",
                path: "docs/x.md",
                commitSha: "a".repeat(SHA_LENGTH),
                questions: [
                    {
                        question: "q",
                        header: "h",
                        options: [{ label: "a" }, { label: "b" }],
                    },
                ],
            });

            expect(outcome.ok).toBe(false);
            expect(outcome).toMatchObject({ status: 501 });
        }
    );

    it("complete_stage closes the discovery with the id as the card id", async () => {
        const outcome = await call("complete_stage", {
            cardId: "d1",
            stage: "spec",
            outcome: "success",
            summary: "2 propostas enviadas.",
        });

        expect(outcome).toEqual({ ok: true, data: { ignored: false } });
        expect(completeMock).toHaveBeenCalledWith(
            expect.objectContaining({
                runId: "r1",
                outcome: "success",
                endReason: "agent",
                summary: "2 propostas enviadas.",
            })
        );
    });

    it("complete_stage with a turn limit exit ends as turn_limit", async () => {
        await call("complete_stage", {
            cardId: "d1",
            stage: "spec",
            outcome: "failed",
            summary: "x",
            runnerExit: "turn_limit",
        });

        expect(completeMock).toHaveBeenCalledWith(
            expect.objectContaining({ endReason: "turn_limit" })
        );
    });

    it("complete_stage refuses another id or stage", async () => {
        expect(
            await call("complete_stage", {
                cardId: "other",
                stage: "spec",
                outcome: "success",
                summary: "x",
            })
        ).toMatchObject({ code: "AGENT_CARD_MISMATCH" });
        expect(
            await call("complete_stage", {
                cardId: "d1",
                stage: "analyze",
                outcome: "success",
                summary: "x",
            })
        ).toMatchObject({ code: "AGENT_STAGE_MISMATCH" });
    });

    it("complete_stage after the run closed is a harmless repeat", async () => {
        const outcome = await call(
            "complete_stage",
            {
                cardId: "d1",
                stage: "spec",
                outcome: "success",
                summary: "x",
            },
            discoveryCtx({ run: { ...run, active: false } })
        );

        expect(outcome).toEqual({ ok: true, data: { ignored: true } });
        expect(completeMock).not.toHaveBeenCalled();
    });
});

describe("a card run calling the discovery tools", () => {
    it.each(["get_discovery", "propose_spec"])(
        "%s answers AGENT_TOOL_NOT_AVAILABLE",
        async (tool) => {
            const ctx = {
                kind: "card",
                run: runFixture(),
                board,
                card: {},
                now: NOW,
            } as unknown as AgentContext;

            const outcome = await callAgentTool(
                tool,
                tool === "propose_spec" ? proposal() : { discoveryId: "d1" },
                ctx
            );

            expect(outcome).toMatchObject({
                ok: false,
                code: "AGENT_TOOL_NOT_AVAILABLE",
                status: 501,
            });
        }
    );
});
