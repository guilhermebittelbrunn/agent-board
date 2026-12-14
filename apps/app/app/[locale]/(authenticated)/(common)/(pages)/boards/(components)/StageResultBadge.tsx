import { Badge } from "@repo/design-system/components/ui/badge";
import { cn } from "@repo/design-system/lib/utils";
import type { BoardConfig, StageResultTone } from "@repo/kanban-contract";
import type { CardStageResultDTO } from "@repo/sdk/src/types";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { stageColumnName } from "./stageColumnName";

const VARIANT_OF = {
    positive: "success",
    caution: "warning",
    negative: "destructive",
    neutral: "neutral",
} as const satisfies Record<StageResultTone, string>;

type StageResultBadgeProps = {
    result: CardStageResultDTO;
    config: Pick<BoardConfig, "stages">;
    boardsDictionary: BoardsDictionary;
    className?: string;
};

/** The label the stage reported, as text: the tone only colors it, the stage name goes in the title and to screen readers. */
export function StageResultBadge({
    result,
    config,
    boardsDictionary,
    className,
}: StageResultBadgeProps) {
    const resultCopy = boardsDictionary.board.card.result;
    const stage =
        stageColumnName(config, result.stageKey, boardsDictionary) ??
        result.stageKey;

    return (
        <Badge
            className={cn("min-w-0 max-w-full", className)}
            title={fillMessage(resultCopy.title, {
                stage,
                label: result.label,
            })}
            variant={VARIANT_OF[result.tone]}
        >
            <span className="sr-only">
                {fillMessage(resultCopy.stagePrefix, { stage })}
            </span>
            <span className="truncate">{result.label}</span>
        </Badge>
    );
}
