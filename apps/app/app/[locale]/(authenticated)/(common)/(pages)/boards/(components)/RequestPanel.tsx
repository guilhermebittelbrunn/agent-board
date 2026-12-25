"use client";

import { Card } from "@repo/design-system/components/ui/card";
import { getDictionary } from "@repo/internationalization/client";
import type { CardDTO } from "@repo/sdk/src/types";
import type { BoardsDictionary } from "./boardConfigIssueMessage";
import { DraftAttachmentList } from "./DraftAttachmentList";
import { FollowupOrigin } from "./FollowupOrigin";
import { type SpecLinkBase, SpecMarkdown } from "./SpecMarkdown";
import { SplitOrigin } from "./SplitOrigin";

export function RequestPanel({
    card,
    boardsDictionary,
    links,
}: {
    card: CardDTO;
    boardsDictionary: BoardsDictionary;
    links: SpecLinkBase;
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
            {request.followup ? (
                <FollowupOrigin
                    boardId={card.boardId}
                    boardsDictionary={boardsDictionary}
                    followup={request.followup}
                />
            ) : null}
            {request.split ? (
                <SplitOrigin
                    boardId={card.boardId}
                    boardsDictionary={boardsDictionary}
                    split={request.split}
                />
            ) : null}
            <SpecMarkdown content={request.text} links={links} />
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
