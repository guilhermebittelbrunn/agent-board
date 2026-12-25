import type { CardDTO, CycleDTO } from "@repo/sdk/src/types";

export type CycleFilterOption = {
    id: string;
    startedAt: string | null;
    createdAt: string | null;
    /** `false` for an id that only the URL carries: no loaded card or cycle matches it. */
    known: boolean;
};

const sortKey = (option: CycleFilterOption) =>
    option.startedAt ?? option.createdAt ?? "";

/** The cycles some card belongs to, newest first, plus the selected ids nothing matches anymore. */
export function cycleFilterOptions(
    cards: readonly CardDTO[],
    cycles: readonly Pick<CycleDTO, "id" | "startedAt" | "createdAt">[],
    cycleIdOf: (card: CardDTO) => string | null,
    selectedIds: readonly string[]
): CycleFilterOption[] {
    const inUse = new Set<string>();
    for (const card of cards) {
        const cycleId = cycleIdOf(card);
        if (cycleId !== null) {
            inUse.add(cycleId);
        }
    }
    const byId = new Map(cycles.map((cycle) => [cycle.id, cycle]));
    const known = [...inUse].map((id): CycleFilterOption => {
        const cycle = byId.get(id);
        return {
            id,
            startedAt: cycle?.startedAt ?? null,
            createdAt: cycle?.createdAt ?? null,
            known: true,
        };
    });
    const unknown = selectedIds
        .filter((id) => !inUse.has(id))
        .map(
            (id): CycleFilterOption => ({
                id,
                startedAt: null,
                createdAt: null,
                known: false,
            })
        );
    return [
        ...known.sort((left, right) =>
            sortKey(right).localeCompare(sortKey(left))
        ),
        ...unknown,
    ];
}
