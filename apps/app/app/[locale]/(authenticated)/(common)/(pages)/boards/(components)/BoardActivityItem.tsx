"use client";

import type { BoardActivityDTO } from "@repo/sdk/src/types";
import { useFormatDisplayDateTime } from "@/shared/lib/formatDisplayDateTime";
import {
    type BoardActivityTextContext,
    describeBoardActivity,
} from "./boardActivityText";

type BoardActivityItemProps = {
    activity: BoardActivityDTO;
    context: BoardActivityTextContext;
};

export function BoardActivityItem({
    activity,
    context,
}: BoardActivityItemProps) {
    const formatDateTime = useFormatDisplayDateTime();
    const { headline, changes } = describeBoardActivity(activity, context);

    return (
        <li className="relative grid min-w-0 grid-cols-[0.6875rem_minmax(0,1fr)] gap-x-3">
            <span
                aria-hidden
                className="mt-[0.3125rem] size-2.5 justify-self-center rounded-full border border-muted-foreground/60 bg-background ring-4 ring-background"
            />
            <div className="flex min-w-0 flex-col gap-1">
                <p className="min-w-0 break-words text-muted-foreground text-xs">
                    <span className="font-medium text-foreground">
                        {headline}
                    </span>
                    {" · "}
                    <time
                        className="tabular-nums"
                        dateTime={activity.createdAt}
                    >
                        {formatDateTime(activity.createdAt)}
                    </time>
                </p>
                {changes.length > 0 ? (
                    <ul className="flex flex-col gap-0.5 break-words text-sm">
                        {changes.map((line) => (
                            <li key={line}>{line}</li>
                        ))}
                    </ul>
                ) : null}
            </div>
        </li>
    );
}
