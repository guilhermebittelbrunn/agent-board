"use client";

import { Badge } from "@repo/design-system/components/ui/badge";
import type { DiscoveryDetailDTO } from "@repo/sdk/src/types";
import { useFormatDisplayDateTime } from "@/shared/lib/formatDisplayDateTime";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { DiscoveryStatusBadge } from "./DiscoveryStatusBadge";
import { focusLine, sourcesLine } from "./discoveryLabels";
import { executorChoiceLabel } from "./executorChoiceOptions";

type DiscoveryDetailHeaderProps = {
    discovery: DiscoveryDetailDTO;
    backUrl: string;
    boardsDictionary: BoardsDictionary;
};

function introOf(
    total: number,
    copy: BoardsDictionary["discoveries"]["detail"]
): string | null {
    if (total === 0) {
        return null;
    }
    return total === 1
        ? copy.introOne
        : fillMessage(copy.intro, { count: total });
}

export function DiscoveryDetailHeader({
    discovery,
    backUrl,
    boardsDictionary,
}: DiscoveryDetailHeaderProps) {
    const formatDateTime = useFormatDisplayDateTime();
    const copy = boardsDictionary.discoveries;
    const intro = introOf(discovery.proposals.length, copy.detail);

    return (
        <div className="flex flex-col gap-3">
            <a
                className="w-fit rounded-xs text-muted-foreground text-sm outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
                href={backUrl}
            >
                {copy.detail.back}
            </a>
            <h1 className="font-semibold text-xl tracking-tight sm:text-2xl">
                {fillMessage(copy.detail.title, {
                    when: formatDateTime(discovery.createdAt),
                })}
            </h1>
            <p aria-live="polite" className="sr-only">
                <DiscoveryStatusBadge
                    boardsDictionary={boardsDictionary}
                    discovery={discovery}
                />
            </p>
            <div className="flex flex-wrap gap-2">
                <Badge variant="secondary">
                    {sourcesLine(discovery.sources, copy)}
                </Badge>
                <Badge variant="secondary">
                    {focusLine(discovery.focus, copy)}
                </Badge>
            </div>
            {discovery.requestedExecutor === "auto" ? null : (
                <p className="text-muted-foreground text-sm">
                    {fillMessage(copy.detail.executor, {
                        executor: executorChoiceLabel(
                            discovery.requestedExecutor,
                            boardsDictionary.executorChoice
                        ),
                    })}
                </p>
            )}
            {intro ? (
                <p className="text-muted-foreground text-sm">{intro}</p>
            ) : null}
        </div>
    );
}
