"use client";

import type { CardDTO } from "@repo/sdk/src/types";
import { ShieldAlertIcon } from "lucide-react";
import { useFindCardBranchChanges } from "../(hooks)/useFindCardBranchChanges";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { readsBranchChangesOnLoad } from "./branchChangesOf";
import {
    hasSensitiveNotice,
    SensitiveChangesNotice,
} from "./SensitiveChangesNotice";

type CardSensitiveChangesProps = {
    boardId: string;
    card: CardDTO;
    boardsDictionary: BoardsDictionary;
};

/** Silent while reading and on failure: the changes section reports the error when opened. */
export function CardSensitiveChanges({
    boardId,
    card,
    boardsDictionary,
}: CardSensitiveChangesProps) {
    const reads = readsBranchChangesOnLoad(card);
    const { data } = useFindCardBranchChanges(boardId, card, reads);
    // A disabled query still returns what the merge dialog or the changes section left in the cache.
    if (!(reads && hasSensitiveNotice(data))) {
        return null;
    }
    const copy = boardsDictionary.cardDetail.sensitiveChanges;

    return (
        <section
            aria-label={copy.label}
            className="flex items-start gap-x-3 rounded-md border border-border bg-muted/40 px-3 py-2"
        >
            <ShieldAlertIcon
                aria-hidden
                className="mt-0.5 size-4 shrink-0 text-warning"
            />
            <SensitiveChangesNotice
                boardsDictionary={boardsDictionary}
                data={data}
                note={fillMessage(copy.note, { base: data.base })}
            />
        </section>
    );
}
