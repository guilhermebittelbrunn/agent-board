import { logEvent } from "@repo/shared/utils/helpers/log";
import { presentCards } from "@/(shared)/lib/card-artifact-image";
import { cardLiveActivityOf } from "@/(shared)/lib/card-live-activity";
import { sortCards } from "@/(shared)/lib/card-order";
import { tickSafely } from "@/(shared)/lib/orchestrator/tick-safely";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { parseCardListQuery } from "@/(shared)/validation/card.schema";
import { requireBoardApi } from "@/app/(guards)/board";

/**
 * A write stamps `updatedAt` with its own clock before the commit, so a card committed just
 * after the previous read can carry an earlier instant. Reading this far back resends a few
 * cards instead of losing one; the app merges them by slug. For the same reason the read
 * instant is taken before the tick, which can take a while and write cards of its own.
 */
const CHANGES_OVERLAP_MS = 60_000;

type ListMode = "full" | "changes" | "unchanged";

export const GET = requireBoardApi("view", async (req, ctx) => {
    const query = parseCardListQuery(req);
    if (!query.ok) {
        return query.response;
    }
    const at = new Date().toISOString();
    const liveActivity = cardLiveActivityOf(
        await tickSafely(ctx.board, ctx.boardSync)
    );
    const { revision } = ctx.boardSync;
    const meta = (mode: ListMode, removedSlugs: string[] = []) => ({
        revision,
        at,
        mode,
        removedSlugs,
        dispatchPause: ctx.board.dispatchPause,
        liveActivity,
    });

    const known = query.value.revision;
    if (revision !== null && known === revision) {
        return Response.json({ data: [], meta: meta("unchanged") });
    }
    if (revision !== null && known !== undefined && query.value.since) {
        const changes = await cardRepository.listChangedSince(
            ctx.board.id,
            new Date(Date.parse(query.value.since) - CHANGES_OVERLAP_MS)
        );
        if (changes !== null) {
            return Response.json({
                data: await presentCards(changes.live),
                meta: meta("changes", changes.removedSlugs),
            });
        }
        logEvent("request", "card_changes_index_missing", {
            boardId: ctx.board.id,
        });
    }

    const cards = await cardRepository.listByBoard(ctx.board.id);
    return Response.json({
        data: await presentCards(sortCards(cards)),
        meta: meta("full"),
    });
});
