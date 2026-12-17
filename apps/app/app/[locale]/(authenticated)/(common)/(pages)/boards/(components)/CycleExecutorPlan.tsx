import { Badge } from "@repo/design-system/components/ui/badge";
import type {
    BoardConfig,
    CycleExecutorPlanEntry,
} from "@repo/kanban-contract";
import type { BoardsDictionary } from "./boardConfigIssueMessage";
import { executorChoiceLabel } from "./executorChoiceOptions";
import { stageColumnName } from "./stageColumnName";

type CycleExecutorPlanProps = {
    plan: readonly CycleExecutorPlanEntry[];
    config: Pick<BoardConfig, "stages">;
    boardsDictionary: BoardsDictionary;
};

/** Where each stage of the cycle runs, and why one asked for another executor runs in automatic mode. */
export function CycleExecutorPlan({
    plan,
    config,
    boardsDictionary,
}: CycleExecutorPlanProps) {
    const choiceCopy = boardsDictionary.executorChoice;
    const planCopy = boardsDictionary.cycles.new.executor;
    return (
        <section className="flex flex-col gap-2">
            <h2 className="font-medium text-sm">{planCopy.planTitle}</h2>
            <ul className="flex flex-col gap-1.5 text-sm">
                {plan.map((entry) => (
                    <li
                        className="flex flex-wrap items-center gap-x-2 gap-y-1"
                        key={entry.stageKey}
                    >
                        <span className="min-w-0">
                            {stageColumnName(
                                config,
                                entry.stageKey,
                                boardsDictionary
                            ) ?? entry.stageKey}
                        </span>
                        <Badge variant="secondary">
                            {executorChoiceLabel(entry.executor, choiceCopy)}
                        </Badge>
                        {entry.fallback === null ? null : (
                            <span className="text-pretty text-muted-foreground text-xs">
                                {planCopy.fallback[entry.fallback]}
                            </span>
                        )}
                    </li>
                ))}
            </ul>
        </section>
    );
}
