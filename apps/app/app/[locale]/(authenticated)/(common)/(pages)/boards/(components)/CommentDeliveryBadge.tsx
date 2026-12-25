"use client";

import { Badge } from "@repo/design-system/components/ui/badge";
import type { CommentDelivery } from "@repo/kanban-contract";
import { useState } from "react";
import { useFormatDisplayTime } from "@/shared/lib/formatDisplayDateTime";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

const TONE = {
    pending: "neutral",
    delivered: "success",
    undelivered: "warning",
} as const;

export function CommentDeliveryBadge({
    delivery,
    liveCommentCopy,
}: {
    delivery: CommentDelivery;
    liveCommentCopy: BoardsDictionary["cardDetail"]["timeline"]["liveComment"];
}) {
    const formatTime = useFormatDisplayTime();
    // Only a badge that was waiting on screen announces its outcome; the settled ones of the history stay quiet.
    const [announces] = useState(delivery.status === "pending");

    return (
        <span aria-live={announces ? "polite" : "off"}>
            <Badge variant={TONE[delivery.status]}>
                {fillMessage(liveCommentCopy.status[delivery.status], {
                    time: delivery.deliveredAt
                        ? formatTime(delivery.deliveredAt)
                        : "",
                })}
            </Badge>
        </span>
    );
}
