import {
    type BoardConfig,
    type CycleForecastItem,
    cycleForecast,
    type StageEstimates,
} from "@repo/kanban-contract";
import type { CardDTO, CycleDTO } from "@repo/sdk/src/types";

export type CycleForecastRange = { fromIso: string; toIso: string };

/** The finish window of a running cycle; `null` outside `running` or without an estimate for a stage it still needs. */
export function cycleForecastOf({
    cycle,
    cards,
    config,
    estimates,
    now,
}: {
    cycle: Pick<CycleDTO, "status" | "options" | "items">;
    cards: readonly CardDTO[];
    config: Pick<BoardConfig, "stages">;
    estimates: Pick<StageEstimates, "stages"> | undefined;
    now: Date;
}): CycleForecastRange | null {
    if (cycle.status !== "running" || estimates === undefined) {
        return null;
    }
    const cardBySlug = new Map(cards.map((card) => [card.slug, card]));
    const items: CycleForecastItem[] = cycle.items.map((item) => ({
        status: item.status,
        card: cardBySlug.get(item.slug) ?? null,
    }));
    const forecast = cycleForecast({
        config,
        until: cycle.options.until,
        items,
        estimates: estimates.stages,
        now,
    });
    if (forecast === null) {
        return null;
    }
    const at = (ms: number) => new Date(now.getTime() + ms).toISOString();
    return {
        fromIso: at(forecast.remainingMedianMs),
        toIso: at(forecast.remainingP80Ms),
    };
}
