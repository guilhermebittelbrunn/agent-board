import {
    Alert,
    AlertDescription,
    AlertTitle,
} from "@repo/design-system/components/ui/alert";
import type {
    BoardBacklogSyncDTO,
    CardSyncSkipReason,
} from "@repo/sdk/src/types";
import { TriangleAlertIcon } from "lucide-react";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

type BoardSyncSkippedProps = {
    backlogSync: BoardBacklogSyncDTO;
    boardsDictionary: BoardsDictionary;
};

const REASON_KEY: Record<
    CardSyncSkipReason,
    keyof BoardsDictionary["board"]["skipped"]["reasons"]
> = {
    not_found: "notFound",
    slug_invalid: "slugInvalid",
    slug_duplicated: "slugDuplicated",
    limit: "limit",
};

/** The files the last sync left out; they stay until the next sync replaces them. */
export function BoardSyncSkipped({
    backlogSync,
    boardsDictionary,
}: BoardSyncSkippedProps) {
    const skippedCopy = boardsDictionary.board.skipped;
    const hidden = backlogSync.skippedTotal - backlogSync.skipped.length;

    return (
        <Alert>
            <TriangleAlertIcon aria-hidden />
            <AlertTitle>{skippedCopy.title}</AlertTitle>
            <AlertDescription>
                <ul className="flex flex-col gap-1">
                    {backlogSync.skipped.map((skip) => (
                        <li key={`${skip.path}-${skip.reason}`}>
                            <span
                                className="break-all font-mono text-xs"
                                translate="no"
                            >
                                {skip.path}
                            </span>
                            {" · "}
                            {skippedCopy.reasons[REASON_KEY[skip.reason]]}
                        </li>
                    ))}
                    {hidden > 0 ? (
                        <li>
                            {fillMessage(skippedCopy.more, { count: hidden })}
                        </li>
                    ) : null}
                </ul>
            </AlertDescription>
        </Alert>
    );
}
