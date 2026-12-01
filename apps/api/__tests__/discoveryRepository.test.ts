import { Timestamp } from "firebase-admin/firestore";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DiscoveryProposalRecord } from "@/(shared)/mappers/discovery.mapper";

const { fake } = await vi.hoisted(async () => {
    const { createFakeFirestore } = await import("./fakeFirestore");
    return { fake: createFakeFirestore() };
});

vi.mock("@/(shared)/infra/database", () => ({ default: fake.db }));
vi.mock("server-only", () => ({}));

const { discoveryRepository } = await import(
    "@/(shared)/repositories/discovery.repository"
);

const at = (iso: string) => Timestamp.fromDate(new Date(iso));

const proposalDoc = (id: string, status = "pending") => ({
    id,
    slug: id,
    title: `Proposta ${id}`,
    summary: "s",
    specMarkdown: "# x",
    value: "high",
    effort: "small",
    dependsOn: [],
    evidence: [{ kind: "code", text: "x", ref: null, sources: [] }],
    status,
    discardReason: null,
    decidedBy: null,
    decidedAt: null,
    cardSlug: null,
    proposedAt: at("2026-11-30T12:00:00.000Z"),
});

const seedDiscovery = (id: string, overrides: Record<string, unknown> = {}) => {
    fake.seed(`discovery/${id}`, {
        boardId: "b1",
        status: "done",
        endReason: "agent",
        sources: ["code"],
        focus: "product",
        context: "",
        count: 3,
        requestedBy: { userId: "u1", login: "octo" },
        runId: null,
        activeRunId: null,
        summary: null,
        proposals: [proposalDoc("p1")],
        createdAt: at("2026-11-30T10:00:00.000Z"),
        startedAt: null,
        finishedAt: null,
        updatedAt: at("2026-11-30T10:00:00.000Z"),
        deletedAt: null,
        ...overrides,
    });
};

const accept = (proposal: DiscoveryProposalRecord) =>
    proposal.status === "pending"
        ? { ok: true as const, patch: { status: "accepted" as const } }
        : {
              ok: false as const,
              code: "DISCOVERY_PROPOSAL_ALREADY_DECIDED",
              status: 409,
          };

beforeEach(() => {
    fake.reset();
});

describe("discoveryRepository.listByBoard", () => {
    it("lists only the board's live discoveries, newest first", async () => {
        seedDiscovery("d1");
        seedDiscovery("d2", {
            createdAt: at("2026-11-30T11:00:00.000Z"),
        });
        seedDiscovery("d3", { boardId: "other" });
        seedDiscovery("d4", { deletedAt: at("2026-11-30T11:30:00.000Z") });

        const list = await discoveryRepository.listByBoard("b1");

        expect(list.map((discovery) => discovery.id)).toEqual(["d2", "d1"]);
    });

    it("returns an empty list for a board without discoveries", async () => {
        expect(await discoveryRepository.listByBoard("b1")).toEqual([]);
    });
});

describe("discoveryRepository.findInBoard", () => {
    it("answers null for a discovery of another board", async () => {
        seedDiscovery("d1", { boardId: "other" });

        expect(await discoveryRepository.findInBoard("b1", "d1")).toBeNull();
    });

    it("answers the discovery of the board", async () => {
        seedDiscovery("d1");

        expect((await discoveryRepository.findInBoard("b1", "d1"))?.id).toBe(
            "d1"
        );
    });
});

describe("discoveryRepository.updateProposal", () => {
    const update = (boardId: string, discoveryId: string, proposalId = "p1") =>
        discoveryRepository.updateProposal({
            boardId,
            discoveryId,
            proposalId,
            plan: accept,
        });

    it("answers DISCOVERY_NOT_FOUND for a discovery of another board and writes nothing", async () => {
        seedDiscovery("d1", { boardId: "other" });

        const result = await update("b1", "d1");

        expect(result).toMatchObject({
            ok: false,
            code: "DISCOVERY_NOT_FOUND",
            status: 404,
        });
        expect(fake.writes).toHaveLength(0);
    });

    it("answers DISCOVERY_NOT_FOUND for an unknown or deleted discovery", async () => {
        seedDiscovery("d1", { deletedAt: at("2026-11-30T11:30:00.000Z") });

        expect(await update("b1", "missing")).toMatchObject({
            code: "DISCOVERY_NOT_FOUND",
        });
        expect(await update("b1", "d1")).toMatchObject({
            code: "DISCOVERY_NOT_FOUND",
        });
    });

    it("answers DISCOVERY_PROPOSAL_NOT_FOUND for a proposal the discovery does not have", async () => {
        seedDiscovery("d1");

        expect(await update("b1", "d1", "nope")).toMatchObject({
            ok: false,
            code: "DISCOVERY_PROPOSAL_NOT_FOUND",
            status: 404,
        });
    });

    it("decides the proposal once: the second decision is refused and keeps the first", async () => {
        seedDiscovery("d1", {
            proposals: [proposalDoc("p1"), proposalDoc("p2")],
        });

        const first = await update("b1", "d1");
        const second = await update("b1", "d1");

        expect(first).toMatchObject({ ok: true });
        expect(second).toMatchObject({
            ok: false,
            code: "DISCOVERY_PROPOSAL_ALREADY_DECIDED",
            status: 409,
        });
        const stored = await discoveryRepository.findInBoard("b1", "d1");
        expect(stored?.proposals.map((p) => [p.id, p.status])).toEqual([
            ["p1", "accepted"],
            ["p2", "pending"],
        ]);
    });
});

describe("discoveryRepository.addProposal", () => {
    const sent = (id: string): DiscoveryProposalRecord => ({
        id,
        slug: id,
        title: `Proposta ${id}`,
        summary: "s",
        specMarkdown: "# x",
        value: "low",
        effort: "small",
        dependsOn: [],
        evidence: [{ kind: "code", text: "x", ref: null, sources: [] }],
        status: "pending",
        discardReason: null,
        decidedBy: null,
        decidedAt: null,
        cardSlug: null,
        proposedAt: "2026-11-30T12:00:00.000Z",
    });

    it("hands the plan only the other discoveries of the same board", async () => {
        seedDiscovery("d1");
        seedDiscovery("d2");
        seedDiscovery("d3", { boardId: "other" });
        const seen: string[] = [];

        await discoveryRepository.addProposal({
            discoveryId: "d1",
            plan: (_discovery, siblings) => {
                seen.push(...siblings.map((other) => other.id));
                return { ok: true, proposal: sent("p2") };
            },
        });

        expect(seen).toEqual(["d2"]);
    });

    it("appends the proposal and answers how many are left", async () => {
        seedDiscovery("d1");

        const result = await discoveryRepository.addProposal({
            discoveryId: "d1",
            plan: () => ({ ok: true, proposal: sent("p2") }),
        });

        expect(result).toMatchObject({ ok: true, remaining: 1 });
        const stored = await discoveryRepository.findInBoard("b1", "d1");
        expect(stored?.proposals.map((p) => p.id)).toEqual(["p1", "p2"]);
    });

    it("keeps the document untouched when the plan refuses", async () => {
        seedDiscovery("d1");

        const result = await discoveryRepository.addProposal({
            discoveryId: "d1",
            plan: () => ({
                ok: false,
                code: "AGENT_PROPOSAL_REPEATED",
                status: 409,
            }),
        });

        expect(result).toMatchObject({ code: "AGENT_PROPOSAL_REPEATED" });
        expect(fake.writes).toHaveLength(0);
    });

    it("answers DISCOVERY_NOT_FOUND for an unknown discovery", async () => {
        expect(
            await discoveryRepository.addProposal({
                discoveryId: "missing",
                plan: () => ({ ok: true, proposal: sent("p2") }),
            })
        ).toMatchObject({ code: "DISCOVERY_NOT_FOUND", status: 404 });
    });
});
