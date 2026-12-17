"use client";

import { buttonVariants } from "@repo/design-system/components/ui/button";
import { getDictionary } from "@repo/internationalization/client";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import { PlusIcon } from "lucide-react";
import Link from "next/link";
import { Container } from "@/shared/components/ui/Container";
import { Header } from "@/shared/components/ui/Header";
import { PageHeader } from "@/shared/components/ui/PageHeader";
import { COMMON_ROUTES } from "../../../../paths";
import { BoardCard } from "../../(components)/BoardCard";
import { BoardsFirstAccess } from "../../(components)/BoardsFirstAccess";
import { useListBoards } from "../../(hooks)/useListBoards";
import { useListBoardsWaiting } from "../../(hooks)/useListBoardsWaiting";

export function BoardsListClient() {
    const { data: boards, isLoading, error } = useListBoards();
    const { data: waitingList, isLoading: waitingLoading } =
        useListBoardsWaiting();
    const waitingByBoard = new Map(
        waitingList.map((waiting) => [waiting.boardId, waiting])
    );
    const { dictionary, locale } = getDictionary();
    const routes = COMMON_ROUTES(dictionary, locale);
    const boardsDictionary = dictionary.apps.app.pages.common.boards;
    const listCopy = boardsDictionary.list;
    const firstAccessCopy = boardsDictionary.firstAccess;

    const loadError = error
        ? handleClientError(new FormattedError(error, locale))
        : null;
    const isEmpty = !(isLoading || loadError) && boards.length === 0;

    const newBoardButton = (
        <Link className={buttonVariants()} href={routes.boards.create.url}>
            <PlusIcon aria-hidden />
            <span className="sr-only sm:not-sr-only">{listCopy.newBoard}</span>
        </Link>
    );

    return (
        <>
            <Header page={routes.boards.list.label} />
            <Container
                header={
                    isEmpty ? (
                        <PageHeader
                            description={firstAccessCopy.subtitle}
                            title={firstAccessCopy.title}
                        />
                    ) : (
                        <PageHeader
                            actions={newBoardButton}
                            description={listCopy.subtitle}
                            title={listCopy.title}
                        />
                    )
                }
                loadError={loadError}
                loading={isLoading}
            >
                <div className="flex w-full flex-col gap-6">
                    {isEmpty ? (
                        <BoardsFirstAccess
                            boardsDictionary={boardsDictionary}
                            newBoardUrl={routes.boards.create.url}
                        />
                    ) : (
                        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                            {boards.map((board) => (
                                <li key={board.id}>
                                    <BoardCard
                                        board={board}
                                        boardsDictionary={boardsDictionary}
                                        href={
                                            routes.boards.detail(board.id).url
                                        }
                                        waiting={waitingByBoard.get(board.id)}
                                        waitingLoading={
                                            waitingLoading &&
                                            board.access.effectiveRole !== null
                                        }
                                    />
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </Container>
        </>
    );
}
