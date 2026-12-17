"use client";

import { Button } from "@repo/design-system/components/ui/button";
import { Spinner } from "@repo/design-system/components/ui/spinner";
import { getDictionary } from "@repo/internationalization/client";
import { BOARD_ACTIVITY_RETENTION_DAYS } from "@repo/kanban-contract";
import type { BoardViewDTO } from "@repo/sdk/src/types";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import { useId } from "react";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { LoadErrorState } from "@/shared/components/ui/LoadErrorState";
import { useListBoardActivity } from "../(hooks)/useListBoardActivity";
import { BoardActivityItem } from "./BoardActivityItem";
import { fillMessage } from "./boardConfigIssueMessage";
import { stageColumnName } from "./stageColumnName";

export function BoardActivitySection({ board }: { board: BoardViewDTO }) {
    const { dictionary, locale } = getDictionary();
    const boardsDictionary = dictionary.apps.app.pages.common.boards;
    const activityCopy = boardsDictionary.activity;
    const titleId = useId();
    const activity = useListBoardActivity(board.id);

    const context = {
        activityCopy,
        rolesCopy: boardsDictionary.roles,
        lanesCopy: boardsDictionary.board.columns,
        colorNames: boardsDictionary.board.columnColors.names,
        columnOf: (stageKey: string) =>
            stageColumnName(board.config, stageKey, boardsDictionary),
    };

    let body: React.ReactNode;
    if (activity.error) {
        body = (
            <LoadErrorState
                message={handleClientError(
                    new FormattedError(activity.error, locale)
                )}
            />
        );
    } else if (activity.isLoading) {
        body = (
            <div className="flex min-h-40 items-center justify-center">
                <Spinner className="size-5 text-muted-foreground" />
            </div>
        );
    } else if (activity.data.length === 0) {
        body = (
            <EmptyState
                description={activityCopy.empty.body}
                title={activityCopy.empty.title}
            />
        );
    } else {
        body = (
            <div className="flex w-full flex-col gap-4">
                <ol
                    aria-label={activityCopy.listLabel}
                    className="flex flex-col gap-5"
                >
                    {activity.data.map((entry) => (
                        <BoardActivityItem
                            activity={entry}
                            context={context}
                            key={entry.id}
                        />
                    ))}
                </ol>
                {activity.hasNextPage ? (
                    <Button
                        className="self-start"
                        disabled={activity.isFetchingNextPage}
                        loading={activity.isFetchingNextPage}
                        onClick={() => activity.fetchNextPage()}
                        variant="outline"
                    >
                        {activityCopy.loadMore}
                    </Button>
                ) : null}
            </div>
        );
    }

    return (
        <section aria-labelledby={titleId} className="flex flex-col gap-6">
            <div className="flex flex-col gap-1">
                <h2 className="font-semibold text-sm leading-5" id={titleId}>
                    {activityCopy.title}
                </h2>
                <p className="text-muted-foreground text-sm">
                    {fillMessage(activityCopy.subtitle, {
                        days: BOARD_ACTIVITY_RETENTION_DAYS,
                    })}
                </p>
            </div>
            {body}
        </section>
    );
}
