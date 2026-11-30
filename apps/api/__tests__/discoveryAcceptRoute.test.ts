import {
    type BoardRole,
    canPrioritizeCards,
    canTriggerStages,
    DISCARD_REASON_MAX,
} from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DiscoveryProposalRecord } from "@/(shared)/mappers/discovery.mapper";

const {
    access,
    store,
    executorChoiceMock,
    githubMock,
    createDraftMock,
    triggerMock,
} = vi.hoisted(() => ({
    access: { role: "operator" as string },
    store: { proposal: null as unknown as DiscoveryProposalRecord },
    executorChoiceMock: vi.fn(),
    githubMock: vi.fn(),
    createDraftMock: vi.fn(),
    triggerMock: vi.fn(),
}));

const BOARD_ID = "b1";
const AT = "2026-11-30T12:00:00.000Z";

const checks: Record<string, (role: BoardRole | null) => boolean> = {
    trigger: canTriggerStages,
    prioritize: canPrioritizeCards,
};

vi.mock("@/app/(guards)/board", () => ({
    requireBoardApi:
        (
            capability: string,
            handler: (req: NextRequest, ctx: unknown) => Promise<Response>
        ) =>
        async (req: NextRequest, ctx: { params: Promise<unknown> }) => {
            if (!checks[capability]?.(access.role as BoardRole)) {
                return Response.json(
                    { error: { code: "BOARD_ROLE_INSUFFICIENT" } },
                    { status: 403 }
                );
            }
            return handler(req, {
                params: await ctx.params,
                board: {
                    id: BOARD_ID,
                    config: { specAuthoring: { runners: ["local"] } },
                    repository: { owner: "o", name: "n" },
                    stageSettings: {},
                },
                profile: { id: "u1" },
                member: { login: "octo" },
            });
        },
}));

vi.mock("@/(shared)/lib/orchestrator/executor-choice", () => ({
    chooseExecutorFor: (...args: unknown[]) => executorChoiceMock(...args),
}));
vi.mock("@/(shared)/lib/github/github-client", () => ({
    getGithubClient: () => githubMock(),
}));
vi.mock("@/(shared)/lib/orchestrator/orchestrator", () => ({
    triggerStage: (...args: unknown[]) => triggerMock(...args),
}));
vi.mock("@/(shared)/mappers/card.mapper", () => ({
    toCardDTO: (stored: unknown) => stored,
}));
vi.mock("@/(shared)/lib/spec-draft", () => ({
    createSpecDraft: (...args: unknown[]) => createDraftMock(...args),
}));
vi.mock("@/(shared)/repositories/discovery.repository", () => ({
    discoveryRepository: {
        updateProposal: (input: {
            proposalId: string;
            plan: (
                proposal: DiscoveryProposalRecord
            ) =>
                | { ok: true; patch: Partial<DiscoveryProposalRecord> }
                | { ok: false; code: string; status: number };
        }) => {
            if (input.proposalId !== store.proposal.id) {
                return Promise.resolve({
                    ok: false,
                    code: "DISCOVERY_PROPOSAL_NOT_FOUND",
                    status: 404,
                });
            }
            const planned = input.plan(store.proposal);
            if (!planned.ok) {
                return Promise.resolve(planned);
            }
            store.proposal = { ...store.proposal, ...planned.patch };
            return Promise.resolve({ ok: true, proposal: store.proposal });
        },
    },
}));

const acceptRoute = await import(
    "@/app/(routes)/boards/[id]/discoveries/[discoveryId]/proposals/[proposalId]/accept/route"
);
const discardRoute = await import(
    "@/app/(routes)/boards/[id]/discoveries/[discoveryId]/proposals/[proposalId]/discard/route"
);

const proposal = (): DiscoveryProposalRecord => ({
    id: "p1",
    slug: "runner-resume",
    title: "Retomar a etapa quando o runner cai",
    summary: "s",
    specMarkdown: "---\nid: runner-resume\n---\n# Retomar",
    value: "high",
    effort: "medium",
    dependsOn: [],
    evidence: [{ kind: "code", text: "x", ref: null, sources: [] }],
    status: "pending",
    discardReason: null,
    decidedBy: null,
    decidedAt: null,
    cardSlug: null,
    proposedAt: AT,
});

const card = {
    id: "b1__runner-resume",
    boardId: BOARD_ID,
    slug: "runner-resume",
    title: "Retomar a etapa quando o runner cai",
    lane: "drafts",
    request: null,
    createdAt: AT,
    updatedAt: AT,
    deletedAt: null,
};

const run = {
    id: "r1",
    boardId: BOARD_ID,
    cardId: card.id,
    stageKey: "spec",
    command: "/spec",
    model: "opus",
    effort: "high",
    maxTurns: 80,
    branch: "feat/runner-resume",
    trigger: "drag",
    triggeredBy: { userId: "u1", login: "octo" },
    cycleId: null,
    executor: "local",
    status: "queued",
    outcome: null,
    endReason: null,
    queuedAt: AT,
    startedAt: null,
    deadlineAt: null,
    finishedAt: null,
};

const post = (body: unknown) =>
    new Request("http://localhost/x", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
    }) as unknown as NextRequest;

const params = (id = "p1") => ({
    params: Promise.resolve({
        id: BOARD_ID,
        discoveryId: "d1",
        proposalId: id,
    }),
});

beforeEach(() => {
    access.role = "operator";
    store.proposal = proposal();
    for (const mock of [
        executorChoiceMock,
        githubMock,
        createDraftMock,
        triggerMock,
    ]) {
        mock.mockReset();
    }
    executorChoiceMock.mockResolvedValue({ ok: true, executor: "local" });
    githubMock.mockReturnValue({});
    createDraftMock.mockResolvedValue({ ok: true, card });
    triggerMock.mockResolvedValue({ ok: true, card, run });
});

describe("POST .../proposals/[proposalId]/accept", () => {
    it("creates the draft from the proposal and queues the spec writing", async () => {
        const response = await acceptRoute.POST(
            post({ refine: false }),
            params()
        );

        expect(response.status).toBe(HTTP_STATUS.CREATED);
        const body = await response.json();
        expect(body.data.proposal).toMatchObject({
            status: "accepted",
            cardSlug: "runner-resume",
            decidedByLogin: "octo",
        });
        expect(body.data.card.slug).toBe("runner-resume");
        expect(body.data.run.stageKey).toBe("spec");
        expect(createDraftMock).toHaveBeenCalledWith(
            expect.objectContaining({
                slugBase: "runner-resume",
                title: "Retomar a etapa quando o runner cai",
                text: "---\nid: runner-resume\n---\n# Retomar",
                attachments: [],
                proposal: {
                    discoveryId: "d1",
                    proposalId: "p1",
                    refine: false,
                },
            })
        );
        expect(triggerMock).toHaveBeenCalledWith(
            expect.objectContaining({
                slug: "runner-resume",
                stageKey: "spec",
                trigger: "drag",
            })
        );
    });

    it("hands the refinement choice to the draft", async () => {
        await acceptRoute.POST(post({ refine: true }), params());

        expect(createDraftMock).toHaveBeenCalledWith(
            expect.objectContaining({
                proposal: expect.objectContaining({ refine: true }),
            })
        );
    });

    it("changes nothing when there is no executor", async () => {
        executorChoiceMock.mockResolvedValue({
            ok: false,
            refusal: "no_executor",
        });

        const response = await acceptRoute.POST(
            post({ refine: false }),
            params()
        );

        expect(response.status).toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
        expect(store.proposal.status).toBe("pending");
        expect(createDraftMock).not.toHaveBeenCalled();
    });

    it("refuses a proposal that was already decided", async () => {
        await acceptRoute.POST(post({ refine: false }), params());

        const second = await acceptRoute.POST(
            post({ refine: false }),
            params()
        );

        expect(second.status).toBe(HTTP_STATUS.CONFLICT);
        expect((await second.json()).error.code).toBe(
            "DISCOVERY_PROPOSAL_ALREADY_DECIDED"
        );
        expect(createDraftMock).toHaveBeenCalledTimes(1);
    });

    it("gives the proposal back when no draft slug is free", async () => {
        createDraftMock.mockResolvedValue({
            ok: false,
            code: "SPEC_DRAFT_SLUG_UNAVAILABLE",
            status: 409,
        });

        const response = await acceptRoute.POST(
            post({ refine: false }),
            params()
        );

        expect(response.status).toBe(HTTP_STATUS.CONFLICT);
        expect((await response.json()).error.code).toBe(
            "SPEC_DRAFT_SLUG_UNAVAILABLE"
        );
        expect(store.proposal).toMatchObject({
            status: "pending",
            decidedBy: null,
            decidedAt: null,
        });
        expect(triggerMock).not.toHaveBeenCalled();
    });

    it("answers run null when the writing could not be queued, keeping the card", async () => {
        triggerMock.mockResolvedValue({
            ok: false,
            code: "CARD_RUN_ACTIVE",
            status: 409,
        });

        const response = await acceptRoute.POST(
            post({ refine: false }),
            params()
        );

        expect(response.status).toBe(HTTP_STATUS.CREATED);
        const body = await response.json();
        expect(body.data.run).toBeNull();
        expect(body.data.card.slug).toBe("runner-resume");
        expect(store.proposal.status).toBe("accepted");
    });

    it("answers 404 for a proposal the discovery does not have", async () => {
        const response = await acceptRoute.POST(
            post({ refine: false }),
            params("nope")
        );

        expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
        expect((await response.json()).error.code).toBe(
            "DISCOVERY_PROPOSAL_NOT_FOUND"
        );
    });

    it("refuses a viewer and a body without refine", async () => {
        access.role = "viewer";
        expect(
            (await acceptRoute.POST(post({ refine: false }), params())).status
        ).toBe(HTTP_STATUS.FORBIDDEN);

        access.role = "operator";
        expect((await acceptRoute.POST(post({}), params())).status).toBe(
            HTTP_STATUS.BAD_REQUEST
        );
    });
});

describe("POST .../proposals/[proposalId]/discard", () => {
    it("discards with the reason and who decided", async () => {
        const response = await discardRoute.POST(
            post({ reason: "  Fora do escopo.  " }),
            params()
        );

        expect(response.status).toBe(HTTP_STATUS.OK);
        expect((await response.json()).data).toMatchObject({
            status: "discarded",
            discardReason: "Fora do escopo.",
            decidedByLogin: "octo",
        });
    });

    it("requires a reason of 1 to 300 characters", async () => {
        for (const reason of ["", "   ", "x".repeat(DISCARD_REASON_MAX + 1)]) {
            const response = await discardRoute.POST(
                post({ reason }),
                params()
            );
            expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
        }
        expect(store.proposal.status).toBe("pending");
    });

    it("refuses a second decision on the same proposal", async () => {
        await discardRoute.POST(post({ reason: "x" }), params());

        const second = await discardRoute.POST(post({ reason: "y" }), params());

        expect(second.status).toBe(HTTP_STATUS.CONFLICT);
        expect((await second.json()).error.code).toBe(
            "DISCOVERY_PROPOSAL_ALREADY_DECIDED"
        );
        expect(store.proposal.discardReason).toBe("x");
    });

    it("refuses a viewer", async () => {
        access.role = "viewer";

        const response = await discardRoute.POST(
            post({ reason: "x" }),
            params()
        );

        expect(response.status).toBe(HTTP_STATUS.FORBIDDEN);
    });
});
