import { isDiscardedOrDiscarding } from "@repo/kanban-contract";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";
import { cardRepository } from "@/(shared)/repositories/card.repository";

/**
 * The dependencies of a split part that still matter: a card deleted or discarded since the
 * split is not asked from the spec.
 */
export async function liveSplitDependencies(
    card: Pick<CardRecord, "boardId" | "request">
): Promise<{ slug: string; title: string }[]> {
    const dependencies = card.request?.split?.dependsOn ?? [];
    const found = await Promise.all(
        dependencies.map(({ slug }) =>
            cardRepository.findBySlug(card.boardId, slug)
        )
    );
    return dependencies.filter((_, index) => {
        const dependency = found[index];
        return dependency != null && !isDiscardedOrDiscarding(dependency);
    });
}
