import { describe, expect, it } from "vitest";
import {
    AGENT_MCP_TOOLS,
    getDiscoveryInputSchema,
    proposeSpecInputSchema,
} from "../src/agentContract";
import {
    createDiscoverySchema,
    DISCOVERY_CONTEXT_MAX,
    discoveryCounts,
    discoveryEvidenceSchema,
    isDiscoveryLive,
    proposalKeys,
} from "../src/discovery";

const codeEvidence = {
    kind: "code",
    text: "Uma execução interrompida só termina por tempo limite.",
    ref: "apps/runner/src/run-job.ts:212",
};

const proposal = {
    discoveryId: "d1",
    slug: "runner-resume",
    title: "Retomar a etapa quando o runner cai",
    summary: "Se o runner cai, o card fica rodando até o tempo limite.",
    specMarkdown: "---\nid: runner-resume\n---\n# Retomar",
    value: "high",
    effort: "medium",
    evidence: [codeEvidence],
};

describe("createDiscoverySchema", () => {
    const valid = { sources: ["code", "backlog"], focus: "product", count: 5 };

    it("accepts the form defaults and fills an empty context", () => {
        const parsed = createDiscoverySchema.parse(valid);
        expect(parsed.context).toBe("");
    });

    it("defaults the requested executor to auto and refuses an unknown one", () => {
        expect(createDiscoverySchema.parse(valid).requestedExecutor).toBe(
            "auto"
        );
        expect(
            createDiscoverySchema.safeParse({
                ...valid,
                requestedExecutor: "gpu",
            }).success
        ).toBe(false);
    });

    it("rejects empty and repeated sources", () => {
        expect(
            createDiscoverySchema.safeParse({ ...valid, sources: [] }).success
        ).toBe(false);
        expect(
            createDiscoverySchema.safeParse({
                ...valid,
                sources: ["code", "code"],
            }).success
        ).toBe(false);
    });

    it("rejects a count other than 3, 5 or 8", () => {
        expect(
            createDiscoverySchema.safeParse({ ...valid, count: 4 }).success
        ).toBe(false);
        expect(
            createDiscoverySchema.safeParse({ ...valid, count: 8 }).success
        ).toBe(true);
    });

    it("rejects a context over 2000 characters", () => {
        expect(
            createDiscoverySchema.safeParse({
                ...valid,
                context: "a".repeat(DISCOVERY_CONTEXT_MAX + 1),
            }).success
        ).toBe(false);
    });
});

describe("discoveryEvidenceSchema", () => {
    it("requires an http(s) URL on web evidence", () => {
        const web = {
            kind: "web",
            text: "Outros executores reexecutam o job.",
        };
        expect(
            discoveryEvidenceSchema.safeParse({ ...web, sources: [] }).success
        ).toBe(false);
        expect(
            discoveryEvidenceSchema.safeParse({
                ...web,
                sources: ["javascript:alert(1)"],
            }).success
        ).toBe(false);
        expect(
            discoveryEvidenceSchema.safeParse({
                ...web,
                sources: ["https://example.com/a"],
            }).success
        ).toBe(true);
    });

    it("refuses URLs on code evidence", () => {
        expect(
            discoveryEvidenceSchema.safeParse({
                ...codeEvidence,
                sources: ["https://example.com"],
            }).success
        ).toBe(false);
    });
});

describe("proposeSpecInputSchema", () => {
    it("accepts a proposal with evidence and defaults dependsOn", () => {
        const parsed = proposeSpecInputSchema.parse(proposal);
        expect(parsed.dependsOn).toEqual([]);
    });

    it("rejects a proposal without evidence", () => {
        expect(
            proposeSpecInputSchema.safeParse({ ...proposal, evidence: [] })
                .success
        ).toBe(false);
    });

    it("rejects a slug that is not kebab-case", () => {
        expect(
            proposeSpecInputSchema.safeParse({
                ...proposal,
                slug: "Runner Resume",
            }).success
        ).toBe(false);
    });
});

describe("agent tools", () => {
    it("exposes get_discovery and propose_spec over MCP", () => {
        expect(AGENT_MCP_TOOLS).toContain("get_discovery");
        expect(AGENT_MCP_TOOLS).toContain("propose_spec");
        expect(
            getDiscoveryInputSchema.safeParse({ discoveryId: "" }).success
        ).toBe(false);
    });
});

describe("proposalKeys", () => {
    it("matches a title regardless of accent, case and punctuation", () => {
        const first = proposalKeys({
            slug: "a",
            title: "Interface em vários idiomas!",
        });
        const second = proposalKeys({
            slug: "b",
            title: "interface EM varios idiomas",
        });
        expect(first.some((key) => second.includes(key))).toBe(true);
    });

    it("includes the slug", () => {
        expect(
            proposalKeys({ slug: "multi-language-ui", title: "X" })
        ).toContain("multi-language-ui");
    });
});

describe("discoveryCounts and isDiscoveryLive", () => {
    it("counts proposals by status", () => {
        expect(
            discoveryCounts([
                { status: "pending" },
                { status: "accepted" },
                { status: "discarded" },
                { status: "pending" },
            ])
        ).toEqual({ proposals: 4, accepted: 1, discarded: 1, pending: 2 });
    });

    it("treats queued and running as live", () => {
        expect(isDiscoveryLive("queued")).toBe(true);
        expect(isDiscoveryLive("running")).toBe(true);
        expect(isDiscoveryLive("done")).toBe(false);
        expect(isDiscoveryLive("failed")).toBe(false);
    });
});
