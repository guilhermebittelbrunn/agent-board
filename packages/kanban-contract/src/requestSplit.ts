import { z } from "zod";
import {
    PROPOSAL_SUMMARY_MAX,
    PROPOSAL_TITLE_MAX,
    proposalSlugSchema,
} from "./discovery";
import {
    draftStatus,
    isSplitDecided,
    type SpecDraftInput,
} from "./specAuthoring";

export const SPLIT_PARTS_MIN = 2;
export const SPLIT_PARTS_MAX = 6;
export const SPLIT_REQUEST_MAX = 4000;
const RUN_ID_MAX = 128;

export const splitPartSchema = z.object({
    slug: proposalSlugSchema,
    title: z.string().trim().min(1).max(PROPOSAL_TITLE_MAX),
    summary: z.string().trim().min(1).max(PROPOSAL_SUMMARY_MAX),
    request: z.string().trim().min(1).max(SPLIT_REQUEST_MAX),
    dependsOn: z
        .array(proposalSlugSchema)
        .max(SPLIT_PARTS_MAX - 1)
        .default([]),
});
export type SplitPart = z.infer<typeof splitPartSchema>;

export const splitPartsSchema = z
    .array(splitPartSchema)
    .min(SPLIT_PARTS_MIN)
    .max(SPLIT_PARTS_MAX);

export const SPLIT_PART_STATUSES = ["pending", "created", "dismissed"] as const;
export type SplitPartStatus = (typeof SPLIT_PART_STATUSES)[number];

export type RequestSplit = {
    /** The writing round that proposed the parts. */
    runId: string;
    parts: (SplitPart & {
        status: SplitPartStatus;
        draftSlug: string | null;
    })[];
    decidedAt: string | null;
    decidedBy: { userId: string; login: string } | null;
};

/** Where a draft born from a split came from; `dependsOn` holds the slugs the cards ended up with. */
export type RequestSplitOrigin = {
    cardSlug: string;
    cardTitle: string;
    part: number;
    total: number;
    dependsOn: { slug: string; title: string }[];
    /** Titles of the parts this one depends on that nobody turned into a draft. */
    missing: string[];
};

export type SplitProblem =
    | { reason: "duplicate_slug"; slug: string }
    | {
          reason: "unknown_dependency" | "dependency_not_before";
          slug: string;
          dependency: string;
      };

/** A dependency must point to an earlier part, which also rules out cycles. */
export function splitProblem(parts: readonly SplitPart[]): SplitProblem | null {
    const all = new Set(parts.map((part) => part.slug));
    const earlier = new Set<string>();
    for (const { slug, dependsOn } of parts) {
        if (earlier.has(slug)) {
            return { reason: "duplicate_slug", slug };
        }
        const dependency = dependsOn.find((item) => !earlier.has(item));
        if (dependency !== undefined) {
            return {
                reason: all.has(dependency)
                    ? "dependency_not_before"
                    : "unknown_dependency",
                slug,
                dependency,
            };
        }
        earlier.add(slug);
    }
    return null;
}

export const createSplitDraftsSchema = z.object({
    runId: z.string().min(1).max(RUN_ID_MAX),
    slugs: z
        .array(proposalSlugSchema)
        .min(1)
        .max(SPLIT_PARTS_MAX)
        .refine((slugs) => new Set(slugs).size === slugs.length),
});

export type CreateSplitDraftsInput = z.infer<typeof createSplitDraftsSchema>;

export type SplitDraftsRefusal =
    | "CARD_SPLIT_ALREADY_DECIDED"
    | "CARD_NOT_DRAFT"
    | "CARD_SPLIT_NOT_READY"
    | "CARD_SPLIT_CHANGED";

/** In this order: decided, not a draft, not ready, another round. */
export function splitDraftsRefusal(
    card: SpecDraftInput & {
        split?: Pick<RequestSplit, "runId" | "decidedAt"> | null;
    },
    runId: string
): SplitDraftsRefusal | null {
    if (isSplitDecided(card)) {
        return "CARD_SPLIT_ALREADY_DECIDED";
    }
    if (card.lane !== "drafts") {
        return "CARD_NOT_DRAFT";
    }
    if (draftStatus(card) !== "split") {
        return "CARD_SPLIT_NOT_READY";
    }
    return card.split?.runId === runId ? null : "CARD_SPLIT_CHANGED";
}

/** Direct dependencies only: each selected part with the unselected ones it needs. */
export function unselectedDependencies(
    parts: readonly Pick<SplitPart, "slug" | "dependsOn">[],
    selected: ReadonlySet<string>
): { slug: string; dependency: string }[] {
    return parts
        .filter((part) => selected.has(part.slug))
        .flatMap(({ slug, dependsOn }) =>
            dependsOn
                .filter((dependency) => !selected.has(dependency))
                .map((dependency) => ({ slug, dependency }))
        );
}

export const splitDiscardReason = (count: number): string =>
    count === 1 ? "Dividido em 1 tarefa" : `Dividido em ${count} tarefas`;
