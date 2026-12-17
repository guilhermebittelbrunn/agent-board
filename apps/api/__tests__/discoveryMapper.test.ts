import { LAST_RUN_SUMMARY_MAX } from "@repo/kanban-contract";
import { Timestamp } from "firebase-admin/firestore";
import { describe, expect, it } from "vitest";
import {
    discoveryMapper,
    proposalsDocument,
    toDiscoveryDetailDTO,
    toDiscoveryDTO,
} from "@/(shared)/mappers/discovery.mapper";

const AT = "2026-11-30T12:00:00.000Z";
const at = () => Timestamp.fromDate(new Date(AT));

const row = (overrides: Record<string, unknown> = {}) => ({
    id: "d1",
    boardId: "b1",
    status: "done",
    endReason: "agent",
    sources: ["code", "web"],
    focus: "product",
    context: "ctx",
    count: 5,
    requestedBy: { userId: "u1", login: "octo" },
    runId: "r1",
    activeRunId: null,
    summary: "2 propostas enviadas.",
    proposals: [
        {
            id: "p1",
            slug: "runner-resume",
            title: "Retomar a etapa",
            summary: "Resumo",
            specMarkdown: "# secret body",
            value: "high",
            effort: "medium",
            dependsOn: ["local-runner"],
            evidence: [
                { kind: "code", text: "x", ref: "a.ts:1", sources: [] },
                {
                    kind: "web",
                    text: "y",
                    ref: null,
                    sources: ["https://example.com"],
                },
            ],
            status: "pending",
            discardReason: null,
            decidedBy: null,
            decidedAt: null,
            cardSlug: null,
            proposedAt: at(),
        },
        {
            id: "p2",
            slug: "other",
            title: "Outra",
            summary: "Resumo",
            specMarkdown: "# b",
            value: "low",
            effort: "small",
            dependsOn: [],
            evidence: [{ kind: "backlog", text: "z", ref: "s", sources: [] }],
            status: "discarded",
            discardReason: "fora do escopo",
            decidedBy: { userId: "u1", login: "octo" },
            decidedAt: at(),
            cardSlug: null,
            proposedAt: at(),
        },
    ],
    createdAt: at(),
    startedAt: at(),
    finishedAt: at(),
    updatedAt: at(),
    deletedAt: null,
    ...overrides,
});

describe("discoveryMapper", () => {
    it("turns Firestore timestamps, also inside the proposals, into ISO strings", () => {
        const discovery = discoveryMapper.toDTO(row());

        expect(discovery).toMatchObject({
            createdAt: AT,
            startedAt: AT,
            finishedAt: AT,
            deletedAt: null,
        });
        expect(discovery.proposals[0]?.proposedAt).toBe(AT);
        expect(discovery.proposals[1]?.decidedAt).toBe(AT);
    });

    it("keeps the spec markdown out of the DTO and counts the proposals", () => {
        const discovery = discoveryMapper.toDTO(row());
        const dto = toDiscoveryDetailDTO(discovery);

        expect(dto.counts).toEqual({
            proposals: 2,
            accepted: 0,
            discarded: 1,
            pending: 1,
        });
        expect(JSON.stringify(dto)).not.toContain("secret body");
        expect(dto.requestedByLogin).toBe("octo");
        expect(dto.proposals[1]).toMatchObject({
            status: "discarded",
            discardReason: "fora do escopo",
            decidedByLogin: "octo",
        });
        expect(toDiscoveryDTO(discovery)).not.toHaveProperty("proposals");
    });

    it("shows the report of a failed discovery, cut short, and nothing while it did not fail", () => {
        const long = `### /spec — falhou\n\n${"x".repeat(LAST_RUN_SUMMARY_MAX)}`;
        const failed = discoveryMapper.toDTO(
            row({ status: "failed", endReason: "agent", summary: long })
        );

        const summary = toDiscoveryDTO(failed).failureSummary;
        expect(summary?.startsWith("### /spec — falhou")).toBe(true);
        expect(summary?.length).toBeLessThanOrEqual(LAST_RUN_SUMMARY_MAX);
        expect(
            toDiscoveryDTO(discoveryMapper.toDTO(row())).failureSummary
        ).toBeNull();
    });

    it("falls back to safe values for a document with unknown enums", () => {
        const discovery = discoveryMapper.toDTO(
            row({ status: "weird", focus: "weird", sources: ["code", "nope"] })
        );

        expect(discovery.status).toBe("failed");
        expect(discovery.focus).toBe("balanced");
        expect(discovery.sources).toEqual(["code"]);
    });

    it("reads a document without the executor choice as automatic and keeps a stored one", () => {
        expect(discoveryMapper.toDTO(row()).requestedExecutor).toBe("auto");
        expect(
            toDiscoveryDTO(
                discoveryMapper.toDTO(row({ requestedExecutor: "cloud" }))
            ).requestedExecutor
        ).toBe("cloud");
        expect(
            discoveryMapper.toDTO(row({ requestedExecutor: "gpu" }))
                .requestedExecutor
        ).toBe("auto");
    });

    it("writes the proposals back with Date instants", () => {
        const discovery = discoveryMapper.toDTO(row());
        const [first, second] = proposalsDocument(discovery.proposals);

        expect(first?.proposedAt).toBeInstanceOf(Date);
        expect(first?.decidedAt).toBeNull();
        expect(second?.decidedAt).toBeInstanceOf(Date);
    });
});
