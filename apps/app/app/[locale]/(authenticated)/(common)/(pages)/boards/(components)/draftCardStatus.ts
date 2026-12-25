import type { Badge } from "@repo/design-system/components/ui/badge";
import type { SpecDraftStatus } from "@repo/kanban-contract";
import type { CardRequestDTO } from "@repo/sdk/src/types";
import type { ComponentProps } from "react";
import type { BoardsDictionary } from "./boardConfigIssueMessage";
import { fillMessage } from "./boardConfigIssueMessage";

const VARIANT_OF: Record<
    SpecDraftStatus,
    ComponentProps<typeof Badge>["variant"]
> = {
    writing: "info",
    waiting: "warning",
    ready: "success",
    split: "warning",
    failed: "destructive",
    idle: "neutral",
};

export function draftStatusBadge(
    status: SpecDraftStatus,
    boardsDictionary: BoardsDictionary
) {
    return {
        label: boardsDictionary.drafts.status[status],
        variant: VARIANT_OF[status],
    };
}

export function draftOriginLine(
    request: CardRequestDTO | null,
    boardsDictionary: BoardsDictionary
): string {
    const cardCopy = boardsDictionary.drafts.card;
    const split = request?.split;
    if (split) {
        const values = { part: split.part, total: split.total };
        return split.dependsOn.length === 0
            ? fillMessage(cardCopy.partOf, values)
            : fillMessage(cardCopy.partOfDepending, {
                  ...values,
                  titles: split.dependsOn.map(({ title }) => title).join(", "),
              });
    }
    const attachmentCount = request?.attachments.length ?? 0;
    if (attachmentCount === 0) {
        return cardCopy.origin;
    }
    return attachmentCount === 1
        ? cardCopy.originWithOneAttachment
        : fillMessage(cardCopy.originWithAttachments, {
              count: attachmentCount,
          });
}
