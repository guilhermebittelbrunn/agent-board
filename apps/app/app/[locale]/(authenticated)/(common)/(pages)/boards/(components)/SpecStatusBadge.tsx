import { Badge } from "@repo/design-system/components/ui/badge";
import { cn } from "@repo/design-system/lib/utils";
import { isKnownSpecStatus, type SpecStatus } from "@repo/kanban-contract";
import type { BoardsDictionary } from "./boardConfigIssueMessage";

type SpecStatusBadgeProps = {
    status: string;
    boardsDictionary: BoardsDictionary;
};

const TONE_OF: Record<SpecStatus, { badge: string; dot: string }> = {
    proposed: {
        badge: "border-spec-proposed/30 bg-spec-proposed/10",
        dot: "bg-spec-proposed",
    },
    approved: {
        badge: "border-spec-approved/30 bg-spec-approved/10",
        dot: "bg-spec-approved",
    },
    "in-progress": {
        badge: "border-spec-in-progress/30 bg-spec-in-progress/10",
        dot: "bg-spec-in-progress",
    },
    done: {
        badge: "border-spec-done/30 bg-spec-done/10",
        dot: "bg-spec-done",
    },
    deferred: {
        badge: "border-spec-deferred/30 bg-spec-deferred/10",
        dot: "bg-spec-deferred",
    },
    rejected: {
        badge: "border-spec-rejected/30 bg-spec-rejected/10",
        dot: "bg-spec-rejected",
    },
    superseded: {
        badge: "border-spec-superseded/30 bg-spec-superseded/10",
        dot: "bg-spec-superseded",
    },
};

/** The translated name of a known status; any other status is the file's own text. */
export function specStatusLabel(
    status: string,
    boardsDictionary: BoardsDictionary
): string {
    return isKnownSpecStatus(status)
        ? boardsDictionary.board.specStatus[status]
        : status;
}

export function SpecStatusBadge({
    status,
    boardsDictionary,
}: SpecStatusBadgeProps) {
    if (!isKnownSpecStatus(status)) {
        return <Badge variant="neutral">{status}</Badge>;
    }
    const tone = TONE_OF[status];
    return (
        <Badge
            className={cn("text-foreground", tone.badge)}
            data-spec-status={status}
            variant="outline"
        >
            <span
                aria-hidden
                className={cn("size-1.5 rounded-full", tone.dot)}
            />
            {boardsDictionary.board.specStatus[status]}
        </Badge>
    );
}
