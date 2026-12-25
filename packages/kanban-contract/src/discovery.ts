import { z } from "zod";
import { requestedExecutorSchema } from "./requestedExecutor";
import { DRAFT_REQUEST_MAX } from "./specAuthoring";

const HTTP_PROTOCOL = /^https?$/;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const COMBINING_MARKS = /[̀-ͯ]/g;
const NON_ALPHANUMERIC = /[^a-z0-9]+/g;
const EDGE_DASHES = /^-+|-+$/g;

export const DISCOVERY_SOURCES = ["code", "backlog", "web"] as const;
export type DiscoverySource = (typeof DISCOVERY_SOURCES)[number];

export const DISCOVERY_FOCUSES = [
    "balanced",
    "product",
    "dx",
    "trust",
] as const;
export type DiscoveryFocus = (typeof DISCOVERY_FOCUSES)[number];

const COUNT_SMALL = 3;
const COUNT_MEDIUM = 5;
const COUNT_LARGE = 8;
export const DISCOVERY_COUNTS = [
    COUNT_SMALL,
    COUNT_MEDIUM,
    COUNT_LARGE,
] as const;
export type DiscoveryCount = (typeof DISCOVERY_COUNTS)[number];

export const DISCOVERY_STATUSES = [
    "queued",
    "running",
    "done",
    "failed",
] as const;
export type DiscoveryStatus = (typeof DISCOVERY_STATUSES)[number];

export const PROPOSAL_STATUSES = ["pending", "accepted", "discarded"] as const;
export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];

export const PROPOSAL_VALUES = ["high", "medium", "low"] as const;
export type ProposalValue = (typeof PROPOSAL_VALUES)[number];

export const PROPOSAL_EFFORTS = ["small", "medium", "large"] as const;
export type ProposalEffort = (typeof PROPOSAL_EFFORTS)[number];

export const EVIDENCE_KINDS = ["code", "backlog", "web"] as const;
export type EvidenceKind = (typeof EVIDENCE_KINDS)[number];

export const DISCOVERY_CONTEXT_MAX = 2000;
export const PROPOSAL_TITLE_MAX = 140;
export const PROPOSAL_SUMMARY_MAX = 400;
export const PROPOSAL_SPEC_MAX = DRAFT_REQUEST_MAX;
export const PROPOSAL_DEPENDS_MAX = 10;
export const PROPOSAL_DEPENDS_ITEM_MAX = 80;
export const EVIDENCE_PER_PROPOSAL_MAX = 6;
export const EVIDENCE_TEXT_MAX = 500;
export const EVIDENCE_REF_MAX = 300;
export const EVIDENCE_SOURCES_MAX = 5;
export const DISCARD_REASON_MAX = 300;

export const proposalSlugSchema = z
    .string()
    .min(1)
    .max(PROPOSAL_TITLE_MAX)
    .regex(SLUG);

export const createDiscoverySchema = z.object({
    sources: z
        .array(z.enum(DISCOVERY_SOURCES))
        .min(1)
        .max(DISCOVERY_SOURCES.length)
        .refine((list) => new Set(list).size === list.length, {
            message: "Sources must be unique",
        }),
    focus: z.enum(DISCOVERY_FOCUSES),
    context: z.string().trim().max(DISCOVERY_CONTEXT_MAX).default(""),
    count: z.union([
        z.literal(COUNT_SMALL),
        z.literal(COUNT_MEDIUM),
        z.literal(COUNT_LARGE),
    ]),
    requestedExecutor: requestedExecutorSchema.default("auto"),
});
export type CreateDiscoveryInput = z.infer<typeof createDiscoverySchema>;

export const discoveryEvidenceSchema = z
    .object({
        kind: z.enum(EVIDENCE_KINDS),
        text: z.string().trim().min(1).max(EVIDENCE_TEXT_MAX),
        ref: z
            .string()
            .trim()
            .min(1)
            .max(EVIDENCE_REF_MAX)
            .nullable()
            .default(null),
        sources: z
            .array(z.url({ protocol: HTTP_PROTOCOL }))
            .max(EVIDENCE_SOURCES_MAX)
            .default([]),
    })
    .superRefine((evidence, ctx) => {
        if (evidence.kind === "web" && evidence.sources.length === 0) {
            ctx.addIssue({
                code: "custom",
                path: ["sources"],
                message: "Web evidence needs at least one source URL",
            });
        }
        if (evidence.kind !== "web" && evidence.sources.length > 0) {
            ctx.addIssue({
                code: "custom",
                path: ["sources"],
                message: "Only web evidence carries source URLs",
            });
        }
    });
export type DiscoveryEvidenceInput = z.infer<typeof discoveryEvidenceSchema>;

export const discardProposalSchema = z.object({
    reason: z.string().trim().min(1).max(DISCARD_REASON_MAX),
});
export type DiscardProposalInput = z.infer<typeof discardProposalSchema>;

export const acceptProposalSchema = z.object({ refine: z.boolean() });
export type AcceptProposalInput = z.infer<typeof acceptProposalSchema>;

export const discoverySettingsSchema = z.object({ webSearch: z.boolean() });
export type DiscoverySettingsInput = z.infer<typeof discoverySettingsSchema>;

export function normalizeTitle(title: string): string {
    return title
        .normalize("NFD")
        .replace(COMBINING_MARKS, "")
        .toLowerCase()
        .replace(NON_ALPHANUMERIC, "-")
        .replace(EDGE_DASHES, "");
}

/** The keys a proposal repeats by: its slug, or its title without accents, case or punctuation. */
export function proposalKeys(proposal: {
    slug: string;
    title: string;
}): string[] {
    const keys = [proposal.slug, normalizeTitle(proposal.title)];
    return [...new Set(keys.filter((key) => key !== ""))];
}

export type DiscoveryCounts = {
    proposals: number;
    accepted: number;
    discarded: number;
    pending: number;
};

export function discoveryCounts(
    proposals: readonly { status: ProposalStatus }[]
): DiscoveryCounts {
    const counts: DiscoveryCounts = {
        proposals: proposals.length,
        accepted: 0,
        discarded: 0,
        pending: 0,
    };
    for (const proposal of proposals) {
        counts[proposal.status] += 1;
    }
    return counts;
}

export const isDiscoveryLive = (status: DiscoveryStatus): boolean =>
    status === "queued" || status === "running";
