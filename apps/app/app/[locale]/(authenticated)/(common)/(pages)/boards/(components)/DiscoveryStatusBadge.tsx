import { Badge } from "@repo/design-system/components/ui/badge";
import { isDiscoveryLive } from "@repo/kanban-contract";
import type { DiscoveryDTO } from "@repo/sdk/src/types";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

type DiscoveryStatusBadgeProps = {
    discovery: Pick<DiscoveryDTO, "status" | "counts">;
    boardsDictionary: BoardsDictionary;
};

export function DiscoveryStatusBadge({
    discovery,
    boardsDictionary,
}: DiscoveryStatusBadgeProps) {
    const statusCopy = boardsDictionary.discoveries.status;
    if (isDiscoveryLive(discovery.status)) {
        return (
            <Badge dot pulse variant="info">
                {statusCopy.running}
            </Badge>
        );
    }
    if (discovery.counts.pending > 0) {
        return (
            <Badge dot variant="warning">
                {fillMessage(statusCopy.pending, {
                    count: discovery.counts.pending,
                })}
            </Badge>
        );
    }
    if (discovery.status === "failed") {
        return (
            <Badge dot variant="destructive">
                {statusCopy.failed}
            </Badge>
        );
    }
    return null;
}
