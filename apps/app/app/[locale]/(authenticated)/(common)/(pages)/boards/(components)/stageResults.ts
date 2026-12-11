import type { BoardConfig, StageResultTone } from "@repo/kanban-contract";
import type { CardDTO, CardStageResultDTO } from "@repo/sdk/src/types";
import { stageKeysInColumnOrder } from "./stageColumnName";

const TONE_RANK: Record<StageResultTone, number> = {
    positive: 0,
    caution: 1,
    negative: 2,
    neutral: 3,
};
const WITHOUT_RESULT = 4;

/** The newest result of the card, by when the stage reported it. */
export function latestStageResult(
    card: Pick<CardDTO, "stageResults">
): CardStageResultDTO | null {
    let latest: CardStageResultDTO | null = null;
    for (const result of card.stageResults ?? []) {
        if (latest === null || result.at >= latest.at) {
            latest = result;
        }
    }
    return latest;
}

/** One result per stage in the order of the board's columns; stages gone from board.yml go last, oldest first. */
export function stageResultsInColumnOrder(
    results: CardStageResultDTO[],
    config: Pick<BoardConfig, "stages">
): CardStageResultDTO[] {
    const order = stageKeysInColumnOrder(config);
    const known = order.flatMap((stageKey) =>
        results.filter((result) => result.stageKey === stageKey)
    );
    const gone = results
        .filter((result) => !order.includes(result.stageKey))
        .sort((left, right) => left.at.localeCompare(right.at));
    return [...known, ...gone];
}

function rankOf(card: CardDTO): number {
    const latest = latestStageResult(card);
    return latest === null ? WITHOUT_RESULT : TONE_RANK[latest.tone];
}

/** Positive, caution, negative, neutral, then cards without a result; ties keep the newest result first, then the board's order. */
export function sortByStageResult(cards: CardDTO[]): CardDTO[] {
    return [...cards].sort((left, right) => {
        const byTone = rankOf(left) - rankOf(right);
        if (byTone !== 0) {
            return byTone;
        }
        return (
            latestStageResult(right)?.at.localeCompare(
                latestStageResult(left)?.at ?? ""
            ) ?? 0
        );
    });
}
