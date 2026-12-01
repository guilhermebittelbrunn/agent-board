import { isDiscoveryLive } from "@repo/kanban-contract";
import type { DiscoveryDetailDTO } from "@repo/sdk/src/types";
import type { BoardsDictionary } from "./boardConfigIssueMessage";

const DASHED_NOTE =
    "rounded-lg border border-dashed px-4 py-3 text-muted-foreground text-sm";

type DiscoveryNoticesProps = {
    discovery: DiscoveryDetailDTO;
    boardsDictionary: BoardsDictionary;
};

/** What the page says when there is nothing to decide: still reading, no result, or a failure. */
export function DiscoveryNotices({
    discovery,
    boardsDictionary,
}: DiscoveryNoticesProps) {
    const copy = boardsDictionary.discoveries.detail;
    const hasProposals = discovery.proposals.length > 0;

    return (
        <>
            {discovery.status === "failed" ? (
                <div
                    className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm"
                    role="alert"
                >
                    <p className="font-medium">{copy.failedTitle}</p>
                    <p className="text-muted-foreground">
                        {copy.failed[discovery.endReason ?? "agent"]}
                    </p>
                    {discovery.failureSummary ? (
                        <p className="mt-2 whitespace-pre-wrap break-words font-mono text-muted-foreground text-xs">
                            {discovery.failureSummary}
                        </p>
                    ) : null}
                </div>
            ) : null}
            {isDiscoveryLive(discovery.status) && !hasProposals ? (
                <p className={DASHED_NOTE}>{copy.waiting}</p>
            ) : null}
            {discovery.status === "done" && !hasProposals ? (
                <p className={DASHED_NOTE}>{copy.empty}</p>
            ) : null}
        </>
    );
}
