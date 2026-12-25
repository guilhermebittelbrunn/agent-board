import {
    type RunPerson,
    SPEC_STAGE_KEY,
    type StageSuggestion,
} from "@repo/kanban-contract";
import type { BoardDTO, CardEventDTO } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { GithubClient } from "@/(shared)/lib/github/github-client";
import { triggerStage } from "@/(shared)/lib/orchestrator/orchestrator";
import { createSpecDraft } from "@/(shared)/lib/spec-draft";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";
import type { RunRecord } from "@/(shared)/mappers/run.mapper";
import {
    cardEventRepository,
    type SuggestionRefusal,
} from "@/(shared)/repositories/card-event.repository";

type Board = Pick<BoardDTO, "id" | "config" | "repository" | "stageSettings">;

export type DraftFromSuggestionResult =
    | { ok: false; code: string; status: number }
    | {
          ok: true;
          event: CardEventDTO;
          suggestion: StageSuggestion;
          card: CardRecord;
          run: RunRecord | null;
      };

const REFUSAL_STATUS: Record<SuggestionRefusal, number> = {
    CARD_SUGGESTION_NOT_FOUND: HTTP_STATUS.NOT_FOUND,
    CARD_SUGGESTION_ALREADY_DECIDED: HTTP_STATUS.CONFLICT,
};

/**
 * Reserves the suggestion, then creates the draft from it. The reservation comes first so a
 * double click creates one draft; a draft that could not be created gives the suggestion back.
 * The caller has already checked the executor and the GitHub App, which refuse without
 * changing anything.
 */
export async function draftFromSuggestion(input: {
    board: Board;
    source: Pick<CardRecord, "id" | "boardId" | "slug" | "title">;
    eventId: string;
    index: number;
    by: RunPerson;
    github: GithubClient;
    now?: Date;
}): Promise<DraftFromSuggestionResult> {
    const { board, source, by } = input;
    const now = input.now ?? new Date();
    const target = {
        boardId: source.boardId,
        cardId: source.id,
        eventId: input.eventId,
        index: input.index,
    };

    const reserved = await cardEventRepository.updateSuggestionState({
        ...target,
        at: now,
        plan: (current) =>
            current === null
                ? {
                      ok: true,
                      next: {
                          status: "drafted",
                          by,
                          at: now,
                          draftSlug: null,
                      },
                  }
                : { ok: false, code: "CARD_SUGGESTION_ALREADY_DECIDED" },
    });
    if (!reserved.ok) {
        return {
            ok: false,
            code: reserved.code,
            status: REFUSAL_STATUS[reserved.code],
        };
    }

    const { suggestion } = reserved;
    const giveBack = () =>
        cardEventRepository.updateSuggestionState({
            ...target,
            at: new Date(),
            plan: () => ({ ok: true, next: null }),
        });

    let created: Awaited<ReturnType<typeof createSpecDraft>>;
    try {
        created = await createSpecDraft({
            board,
            text: `${suggestion.title}\n\n${suggestion.body}`,
            title: suggestion.title,
            attachments: [],
            by,
            github: input.github,
            followup: {
                cardSlug: source.slug,
                cardTitle: source.title,
                eventId: input.eventId,
            },
            now,
        });
    } catch (error) {
        await giveBack();
        throw error;
    }
    if (!created.ok) {
        await giveBack();
        return created;
    }

    const linked = await cardEventRepository.updateSuggestionState({
        ...target,
        at: new Date(),
        plan: (current) =>
            current === null
                ? { ok: true, unchanged: true }
                : {
                      ok: true,
                      next: { ...current, draftSlug: created.card.slug },
                  },
    });

    const triggered = await triggerStage({
        board,
        slug: created.card.slug,
        stageKey: SPEC_STAGE_KEY,
        by,
        trigger: "drag",
    });
    // The card exists even when the writing could not be queued; its page offers to run it again.
    return {
        ok: true,
        event: linked.ok ? linked.event : reserved.event,
        suggestion,
        card: triggered.ok ? triggered.card : created.card,
        run: triggered.ok ? triggered.run : null,
    };
}
