"use client";

import { Card } from "@repo/design-system/components/ui/card";
import { getDictionary } from "@repo/internationalization/client";
import type { CardDTO } from "@repo/sdk/src/types";
import type { BoardsDictionary } from "./boardConfigIssueMessage";
import { DraftAttachmentList } from "./DraftAttachmentList";

export function RequestPanel({
    card,
    boardsDictionary,
}: {
    card: CardDTO;
    boardsDictionary: BoardsDictionary;
}) {
    const { locale } = getDictionary();
    const detailCopy = boardsDictionary.drafts.detail;
    const request = card.request;
    if (request === null) {
        return null;
    }
    return (
        <Card className="gap-3 p-4 sm:p-5">
            <h2 className="font-medium text-muted-foreground text-xs">
                {detailCopy.request}
            </h2>
            <p className="max-w-[70ch] whitespace-pre-wrap break-words text-sm leading-6">
                {request.text}
            </p>
            {request.attachments.length > 0 ? (
                <div className="flex flex-col gap-1.5">
                    <h3 className="font-medium text-muted-foreground text-xs">
                        {detailCopy.attachments}
                    </h3>
                    <DraftAttachmentList
                        boardsDictionary={boardsDictionary}
                        items={request.attachments.map((attachment) => ({
                            key: attachment.id,
                            name: attachment.name,
                            size: attachment.size,
                            contentType: attachment.contentType,
                        }))}
                        locale={locale}
                    />
                </div>
            ) : null}
        </Card>
    );
}
