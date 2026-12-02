"use client";

import { Button } from "@repo/design-system/components/ui/button";
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
} from "@repo/design-system/components/ui/empty";
import { getDictionary } from "@repo/internationalization/client";
import { BOARD_ACTIVITY_RETENTION_DAYS } from "@repo/kanban-contract";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import { HistoryIcon } from "lucide-react";
import { useParams } from "next/navigation";
import { Container } from "@/shared/components/ui/Container";
import { Header } from "@/shared/components/ui/Header";
import { PageHeader } from "@/shared/components/ui/PageHeader";
import { COMMON_ROUTES } from "../../../../../paths";
import { activityLinkFor } from "../../../(components)/activityLinkFor";
import { BoardActivityItem } from "../../../(components)/BoardActivityItem";
import { BoardSectionNav } from "../../../(components)/BoardSectionNav";
import { fillMessage } from "../../../(components)/boardConfigIssueMessage";
import { stageColumnName } from "../../../(components)/stageColumnName";
import { useFindBoardById } from "../../../(hooks)/useFindBoardById";
import { useListBoardActivity } from "../../../(hooks)/useListBoardActivity";

export function BoardActivityClient() {
    const params = useParams<{ id: string }>();
    const id = typeof params.id === "string" ? params.id : "";
    const {
        data: board,
        isLoading: isBoardLoading,
        error: boardError,
    } = useFindBoardById(id);
    const activity = useListBoardActivity(id);
    const { dictionary, locale } = getDictionary();
    const routes = COMMON_ROUTES(dictionary, locale);
    const boardsDictionary = dictionary.apps.app.pages.common.boards;
    const activityCopy = boardsDictionary.activity;

    const error = boardError ?? activity.error;
    const loadError = error
        ? handleClientError(new FormattedError(error, locale))
        : null;
    const isLoading = isBoardLoading || activity.isLoading;

    const context = {
        activityCopy,
        rolesCopy: boardsDictionary.roles,
        columnOf: (stageKey: string) =>
            board
                ? stageColumnName(board.config, stageKey, boardsDictionary)
                : null,
    };

    return (
        <>
            <Header
                breadcrumbs={[
                    {
                        label: routes.boards.list.label,
                        href: routes.boards.list.url,
                    },
                ]}
                page={board?.name ?? activityCopy.title}
            />
            <Container
                header={
                    <div className="flex flex-col gap-4">
                        <BoardSectionNav
                            active="activity"
                            boardsDictionary={boardsDictionary}
                            links={{
                                board: routes.boards.detail(id).url,
                                cycles: routes.boards.cycles(id).url,
                                discoveries: routes.boards.discoveries(id).url,
                                settings: routes.boards.settings(id).url,
                                members: routes.boards.members(id).url,
                                credentials: routes.boards.credentials(id).url,
                                activity: activityLinkFor(
                                    board,
                                    routes.boards.activity(id).url
                                ),
                            }}
                        />
                        <PageHeader
                            description={fillMessage(activityCopy.subtitle, {
                                days: BOARD_ACTIVITY_RETENTION_DAYS,
                            })}
                            title={activityCopy.title}
                        />
                    </div>
                }
                loadError={
                    loadError ??
                    (board || isLoading ? null : activityCopy.loadError)
                }
                loading={isLoading}
            >
                {activity.data.length === 0 ? (
                    <Empty>
                        <EmptyHeader>
                            <EmptyMedia variant="icon">
                                <HistoryIcon aria-hidden />
                            </EmptyMedia>
                            <EmptyTitle>{activityCopy.empty.title}</EmptyTitle>
                            <EmptyDescription>
                                {activityCopy.empty.body}
                            </EmptyDescription>
                        </EmptyHeader>
                    </Empty>
                ) : (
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
                )}
            </Container>
        </>
    );
}
