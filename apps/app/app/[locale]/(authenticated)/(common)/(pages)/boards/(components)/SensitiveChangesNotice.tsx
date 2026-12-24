"use client";

import type { CardBranchChangesDTO } from "@repo/sdk/src/types";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

type SensitiveChangesNoticeProps = {
    data: CardBranchChangesDTO;
    boardsDictionary: BoardsDictionary;
    /** What the reader should take from the list, shown only when there is one. */
    note: string;
};

/** A cut list is worth a warning even with nothing found: the rest was never looked at. */
export function hasSensitiveNotice(
    data: CardBranchChangesDTO | undefined
): data is Extract<CardBranchChangesDTO, { status: "ready" }> {
    return (
        data?.status === "ready" &&
        (data.truncated || data.files.some((file) => file.sensitive))
    );
}

export function SensitiveChangesNotice({
    data,
    boardsDictionary,
    note,
}: SensitiveChangesNoticeProps) {
    if (!hasSensitiveNotice(data)) {
        return null;
    }
    const copy = boardsDictionary.cardDetail.sensitiveChanges;
    const { renamedFrom } = boardsDictionary.cardDetail.changes;
    const files = data.files.filter((file) => file.sensitive);

    return (
        <div className="flex w-full min-w-0 flex-col gap-1.5 text-left text-sm">
            <p className="text-pretty font-medium">
                {files.length > 0 ? copy.title : copy.incompleteTitle}
            </p>
            {files.length > 0 ? (
                <ul className="-mx-0.5 flex max-h-60 flex-col gap-1 overflow-y-auto p-0.5">
                    {files.map((file) => (
                        <li key={file.path}>
                            <a
                                className="inline-block break-all rounded-sm py-1 font-mono text-xs underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-ring"
                                href={file.url}
                                rel="noreferrer noopener"
                                target="_blank"
                                translate="no"
                            >
                                {file.status === "renamed" && file.previousPath
                                    ? fillMessage(renamedFrom, {
                                          from: file.previousPath,
                                          to: file.path,
                                      })
                                    : file.path}
                            </a>
                        </li>
                    ))}
                </ul>
            ) : null}
            {data.truncated ? (
                <p className="text-pretty text-muted-foreground text-xs">
                    {copy.incomplete}
                </p>
            ) : null}
            {files.length > 0 ? (
                <p className="text-pretty text-muted-foreground text-xs">
                    {note}
                </p>
            ) : null}
        </div>
    );
}
