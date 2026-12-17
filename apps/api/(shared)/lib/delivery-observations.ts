import { pickDeliveryObservation } from "@repo/kanban-contract";
import { cardEventRepository } from "@/(shared)/repositories/card-event.repository";
import { runRepository } from "@/(shared)/repositories/run.repository";

/** The business observation of each card, from the updates of the stage that opens the pull request. */
export async function loadDeliveryObservations(
    cardIds: readonly string[],
    stageKey: string | null
): Promise<Map<string, string>> {
    const observations = new Map<string, string>();
    if (stageKey === null || cardIds.length === 0) {
        return observations;
    }
    const updates = await Promise.all(
        cardIds.map((id) => cardEventRepository.listStageUpdates(id, stageKey))
    );
    const triggers = await runRepository.findTriggers(
        updates.flat().flatMap((event) => (event.runId ? [event.runId] : []))
    );
    cardIds.forEach((id, index) => {
        const text = pickDeliveryObservation(updates[index] ?? [], triggers);
        if (text !== null) {
            observations.set(id, text);
        }
    });
    return observations;
}
