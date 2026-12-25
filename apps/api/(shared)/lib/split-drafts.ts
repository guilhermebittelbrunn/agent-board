import {
    type RequestSplit,
    type RequestSplitOrigin,
    type RunPerson,
    resolveBranchName,
    SPEC_STAGE_KEY,
    splitDraftsRefusal,
} from "@repo/kanban-contract";
import type { BoardDTO } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { logEvent } from "@repo/shared/utils/helpers/log";
import type { GithubClient } from "@/(shared)/lib/github/github-client";
import { triggerStage } from "@/(shared)/lib/orchestrator/orchestrator";
import {
    isDraftSlugFree,
    newDraftDocument,
    slugCandidates,
} from "@/(shared)/lib/spec-draft";
import { type CardRecord, cardIdFor } from "@/(shared)/mappers/card.mapper";
import {
    cardRepository,
    type SplitDraftWrite,
} from "@/(shared)/repositories/card.repository";

type Board = Pick<BoardDTO, "id" | "config" | "repository" | "stageSettings">;
type Part = RequestSplit["parts"][number];
type Refusal = { ok: false; code: string; status: number };

export type SplitDraftsOutcome =
    | Refusal
    | { ok: true; card: CardRecord; drafts: CardRecord[]; notQueued: number };

const CREATE_ATTEMPTS = 3;

const refuse = (code: string, status: number = HTTP_STATUS.CONFLICT) =>
    ({ ok: false, code, status }) as const;

/** One free slug per part, none repeated inside the batch; `null` when a part runs out. */
async function resolveSlugs(
    board: Board,
    parts: Part[],
    github: GithubClient
): Promise<Map<string, string> | null> {
    const slugs = new Map<string, string>();
    const used = new Set<string>();
    for (const part of parts) {
        let found: string | null = null;
        for (const slug of slugCandidates(part.slug)) {
            if (
                !used.has(slug) &&
                (await isDraftSlugFree({ board, slug, github }))
            ) {
                found = slug;
                break;
            }
        }
        if (found === null) {
            return null;
        }
        used.add(found);
        slugs.set(part.slug, found);
    }
    return slugs;
}

function originOf(
    card: CardRecord,
    chosen: Part[],
    index: number,
    slugs: Map<string, string>
): RequestSplitOrigin {
    const titles = new Map(
        card.split?.parts.map((part) => [part.slug, part.title])
    );
    const dependsOn: RequestSplitOrigin["dependsOn"] = [];
    const missing: string[] = [];
    for (const dependency of chosen[index].dependsOn) {
        const title = titles.get(dependency) ?? dependency;
        const slug = slugs.get(dependency);
        if (slug === undefined) {
            missing.push(title);
        } else {
            dependsOn.push({ slug, title });
        }
    }
    return {
        cardSlug: card.slug,
        cardTitle: card.title,
        part: index + 1,
        total: chosen.length,
        dependsOn,
        missing,
    };
}

function draftsOf(input: {
    board: Board;
    card: CardRecord;
    chosen: Part[];
    slugs: Map<string, string>;
    by: RunPerson;
    now: Date;
}): SplitDraftWrite[] {
    const { board, card, chosen, slugs, by, now } = input;
    return chosen.map((part, index) => {
        const slug = slugs.get(part.slug) ?? part.slug;
        return {
            id: cardIdFor(board.id, slug),
            partSlug: part.slug,
            slug,
            document: newDraftDocument({
                boardId: board.id,
                slug,
                branch: resolveBranchName(board.config, slug),
                config: board.config,
                text: `${part.title}\n\n${part.request}`,
                title: part.title,
                attachments: card.request?.attachments ?? [],
                split: originOf(card, chosen, index, slugs),
                order: index,
                by,
                now,
            }),
        };
    });
}

/** A card whose writing cannot be queued stays in the drafts, where it offers to run again. */
async function queueWriting(
    board: Board,
    drafts: SplitDraftWrite[],
    by: RunPerson
): Promise<number> {
    let notQueued = 0;
    for (const draft of drafts) {
        try {
            const triggered = await triggerStage({
                board,
                slug: draft.slug,
                stageKey: SPEC_STAGE_KEY,
                by,
                trigger: "drag",
            });
            notQueued += triggered.ok ? 0 : 1;
        } catch (error) {
            notQueued += 1;
            logEvent("orchestrator", "split_draft_not_queued", {
                cardId: draft.id,
                reason: error instanceof Error ? error.name : "unknown",
            });
        }
    }
    return notQueued;
}

async function queuedResult(
    board: Board,
    card: CardRecord,
    drafts: SplitDraftWrite[],
    by: RunPerson
): Promise<SplitDraftsOutcome> {
    const notQueued = await queueWriting(board, drafts, by);
    const [original, ...created] = await Promise.all(
        [card.id, ...drafts.map((draft) => draft.id)].map((id) =>
            cardRepository.findById(id)
        )
    );
    return {
        ok: true,
        card: original ?? card,
        drafts: created.filter((draft) => draft !== null),
        notQueued,
    };
}

/**
 * Turns the chosen parts of a split draft into linked drafts. The caller has already checked
 * the executor and the GitHub App, which refuse without changing anything.
 */
export async function createSplitDrafts(input: {
    board: Board;
    card: CardRecord;
    runId: string;
    slugs: string[];
    by: RunPerson;
    github: GithubClient;
    now?: Date;
}): Promise<SplitDraftsOutcome> {
    const { board, card, runId, by } = input;
    const now = input.now ?? new Date();
    const early = splitDraftsRefusal(card, runId);
    if (early !== null) {
        return refuse(early);
    }
    const chosen =
        card.split?.parts.filter((part) => input.slugs.includes(part.slug)) ??
        [];
    if (chosen.length !== input.slugs.length) {
        return refuse("CARD_SPLIT_CHANGED");
    }
    for (let attempt = 0; attempt < CREATE_ATTEMPTS; attempt += 1) {
        const slugs = await resolveSlugs(board, chosen, input.github);
        if (slugs === null) {
            break;
        }
        const drafts = draftsOf({ board, card, chosen, slugs, by, now });
        const written = await cardRepository.splitDraft(card.id, {
            runId,
            drafts,
            by,
            now,
        });
        if (!written.ok) {
            if (written.code === null) {
                continue;
            }
            return written.code === "CARD_NOT_FOUND"
                ? refuse(written.code, HTTP_STATUS.NOT_FOUND)
                : refuse(written.code);
        }
        return await queuedResult(board, card, drafts, by);
    }
    return refuse("SPEC_DRAFT_SLUG_UNAVAILABLE");
}
