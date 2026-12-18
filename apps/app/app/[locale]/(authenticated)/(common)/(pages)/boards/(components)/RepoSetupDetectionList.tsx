import { Card } from "@repo/design-system/components/ui/card";
import { cn } from "@repo/design-system/lib/utils";
import { CheckIcon, CircleDashedIcon, CircleDotIcon } from "lucide-react";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import type { DetectionRow, DetectionState } from "./repoSetupModel";

type RepoSetupDetectionListProps = {
    rows: DetectionRow[];
    baseBranch: string;
    boardsDictionary: BoardsDictionary;
};

const STATE_TONE: Record<DetectionState, string> = {
    found: "text-success",
    partial: "text-warning",
    missing: "text-muted-foreground",
};

function StateIcon({ state }: { state: DetectionState }) {
    const Icon = {
        found: CheckIcon,
        partial: CircleDotIcon,
        missing: CircleDashedIcon,
    }[state];
    return (
        <Icon
            aria-hidden
            className={cn("size-4 shrink-0", STATE_TONE[state])}
        />
    );
}

function noteOf(
    row: DetectionRow,
    items: BoardsDictionary["wizard"]["prepare"]["detection"]["items"]
): string {
    if (row.note === "commandsWithSection") {
        return items.commandsWithSection;
    }
    if (row.note === "commandsWithoutSection") {
        return items.commandsWithoutSection;
    }
    if (row.key === "agents" || row.key === "skills") {
        return fillMessage(items[row.key], {
            found: row.found,
            total: row.total,
        });
    }
    return items[row.key];
}

export function RepoSetupDetectionList({
    rows,
    baseBranch,
    boardsDictionary,
}: RepoSetupDetectionListProps) {
    const copy = boardsDictionary.wizard.prepare.detection;

    return (
        <Card className="gap-0 p-0">
            <div className="flex items-baseline justify-between gap-3 border-b px-4 py-3">
                <h2 className="font-semibold text-sm">{copy.title}</h2>
                <span className="text-muted-foreground text-xs">
                    {fillMessage(copy.readFrom, { branch: baseBranch })}
                </span>
            </div>
            <ul className="flex flex-col divide-y">
                {rows.map((row) => (
                    <li
                        className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2.5"
                        key={row.key}
                    >
                        <StateIcon state={row.state} />
                        <span className="sr-only">{copy[row.state]}</span>
                        <span
                            className="break-all font-mono text-[13px]"
                            translate="no"
                        >
                            {row.label}
                        </span>
                        <span className="text-pretty text-muted-foreground text-xs sm:ml-auto sm:text-right">
                            {noteOf(row, copy.items)}
                        </span>
                    </li>
                ))}
            </ul>
        </Card>
    );
}
