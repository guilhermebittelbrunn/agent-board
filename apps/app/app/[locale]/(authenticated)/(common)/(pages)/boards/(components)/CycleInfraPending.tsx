import type { BoardConfig } from "@repo/kanban-contract";
import type { CycleDTO, CycleInfraPendingDTO } from "@repo/sdk/src/types";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import type { BoardsDictionary } from "./boardConfigIssueMessage";
import { stageColumnName } from "./stageColumnName";

type CycleInfraPendingProps = {
    infraPending: CycleInfraPendingDTO[];
    cycle: Pick<CycleDTO, "items">;
    config: Pick<BoardConfig, "stages">;
    boardsDictionary: BoardsDictionary;
};

/**
 * What agents noted as work outside the code, by spec. The text is the agent's data, so it is
 * shown as plain text, never rendered as markdown or HTML.
 */
export function CycleInfraPending({
    infraPending,
    cycle,
    config,
    boardsDictionary,
}: CycleInfraPendingProps) {
    const copy = boardsDictionary.cycles.detail.infra;
    const groups = cycle.items
        .map((item) => ({
            item,
            entries: infraPending.filter((entry) => entry.slug === item.slug),
        }))
        .filter((group) => group.entries.length > 0);

    return (
        <section className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
                <h2 className="font-semibold text-base tracking-tight">
                    {copy.title}
                </h2>
                <p className="text-pretty text-muted-foreground text-sm">
                    {copy.description}
                </p>
            </div>
            {groups.length === 0 ? (
                <EmptyState description={copy.empty} />
            ) : (
                <div className="flex flex-col divide-y rounded-lg border bg-card">
                    {groups.map(({ item, entries }) => (
                        <div
                            className="flex flex-col gap-2 px-4 py-3"
                            key={item.slug}
                        >
                            <h3 className="font-medium text-sm">
                                {item.title}
                            </h3>
                            <ul className="flex flex-col gap-1.5">
                                {entries.map((entry, index) => (
                                    <li
                                        className="flex flex-col gap-0.5"
                                        key={`${entry.eventId}-${index}`}
                                    >
                                        <p className="whitespace-pre-wrap break-words text-sm">
                                            {entry.text}
                                        </p>
                                        <span className="text-muted-foreground text-xs">
                                            {stageColumnName(
                                                config,
                                                entry.stageKey,
                                                boardsDictionary
                                            ) ?? entry.stageKey}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    ))}
                </div>
            )}
        </section>
    );
}
