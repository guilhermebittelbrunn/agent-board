"use client";

import { Button } from "@repo/design-system/components/ui/button";
import { getDictionary } from "@repo/internationalization/client";
import {
    canPauseDispatches,
    canPrioritizeCards,
    canTriggerStages,
} from "@repo/kanban-contract";
import type { BoardViewDTO, CardDTO } from "@repo/sdk/src/types";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import { PauseIcon, PlusIcon, TriangleAlertIcon } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { type ComponentProps, type ReactNode, useMemo, useState } from "react";
import { Container } from "@/shared/components/ui/Container";
import { Header } from "@/shared/components/ui/Header";
import { PageHeader } from "@/shared/components/ui/PageHeader";
import type { BoardViewMode } from "@/shared/lib/boardViewMode";
import { storeBoardViewMode } from "@/shared/lib/boardViewPreference";
import { COMMON_ROUTES } from "../../../../paths";
import { activityLinkFor } from "../../(components)/activityLinkFor";
import { BoardBacklogEmpty } from "../../(components)/BoardBacklogEmpty";
import { BoardColumns } from "../../(components)/BoardColumns";
import { BoardDispatchPauseBanner } from "../../(components)/BoardDispatchPauseBanner";
import { BoardListView } from "../../(components)/BoardListView";
import { BoardSectionNav } from "../../(components)/BoardSectionNav";
import { BoardSummaryLine } from "../../(components)/BoardSummaryLine";
import { BoardSyncButton } from "../../(components)/BoardSyncButton";
import { BoardSyncSkipped } from "../../(components)/BoardSyncSkipped";
import { BoardViewToggle } from "../../(components)/BoardViewToggle";
import { boardColumnTitle } from "../../(components)/boardColumnTitle";
import {
    type BoardsDictionary,
    fillMessage,
} from "../../(components)/boardConfigIssueMessage";
import type { MoveDestination } from "../../(components)/CardMoveMenu";
import {
    type CardRunCommand,
    CardRunControls,
} from "../../(components)/CardRunControls";
import { DraftCardControls } from "../../(components)/DraftCardControls";
import {
    hasCardOnBoard as boardHasCard,
    type GroupedBoard,
    groupCardsByColumn,
} from "../../(components)/groupCardsByColumn";
import { countRuns } from "../../(components)/hasActiveRun";
import { NewSpecDialog } from "../../(components)/NewSpecDialog";
import type { NotReadyActions } from "../../(components)/NotReadyCards";
import { PauseDispatchesDialog } from "../../(components)/PauseDispatchesDialog";
import { useStageRunDialogs } from "../../(components)/useStageRunDialogs";
import { useBoardCardCrud } from "../../(hooks)/useBoardCardCrud";
import { useBoardCrud } from "../../(hooks)/useBoardCrud";
import { useFindBoardById } from "../../(hooks)/useFindBoardById";
import { useListBoardCards } from "../../(hooks)/useListBoardCards";
import { useSpecDraftCrud } from "../../(hooks)/useSpecDraftCrud";

type BoardScreenProps = {
    view: BoardViewMode;
    board: BoardViewDTO;
    grouped: GroupedBoard;
    canPrioritize: boolean;
    canTrigger: boolean;
    canPause: boolean;
    isResuming: boolean;
    onResume: () => void;
    announcement: string;
    syncButton: ReactNode;
    boardsDictionary: BoardsDictionary;
    cardHref: (slug: string) => string;
    credentialsHref: string;
    onMove: (card: CardDTO, destination: MoveDestination) => void;
    onReorder: (card: CardDTO, slugs: string[], index: number) => void;
    onRunCommand: (card: CardDTO, command: CardRunCommand) => void;
    approvingSlug: string | null;
    onApproveSpec: (card: CardDTO) => void;
    /** Absent for who cannot start a spec draft. */
    onNewDraft?: () => void;
};

function BoardScreen({
    view,
    board,
    grouped,
    canPrioritize,
    canTrigger,
    canPause,
    isResuming,
    onResume,
    announcement,
    syncButton,
    boardsDictionary,
    cardHref,
    credentialsHref,
    onMove,
    onReorder,
    onRunCommand,
    approvingSlug,
    onApproveSpec,
    onNewDraft,
}: BoardScreenProps) {
    const hasCardOnBoard = boardHasCard(grouped);
    const notReady: NotReadyActions = {
        backlog: board.config.backlog,
        canApprove: canPrioritize,
        approvingSlug,
        onApprove: onApproveSpec,
    };

    return (
        <div className="flex w-full min-w-0 flex-col gap-6">
            <p aria-live="polite" className="sr-only">
                {announcement}
            </p>
            {board.dispatchPause ? (
                <BoardDispatchPauseBanner
                    boardsDictionary={boardsDictionary}
                    canResume={canPause}
                    isResuming={isResuming}
                    onResume={onResume}
                    pause={board.dispatchPause}
                />
            ) : null}
            {canTrigger && board.executor === null ? (
                <p className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-sm">
                    <TriangleAlertIcon
                        aria-hidden
                        className="size-4 shrink-0 text-warning"
                    />
                    <span className="min-w-0 text-pretty">
                        {boardsDictionary.board.noExecutor}
                    </span>
                    <Link
                        className="rounded-xs font-medium text-signal underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                        href={credentialsHref}
                    >
                        {boardsDictionary.board.noExecutorLink}
                    </Link>
                </p>
            ) : null}
            {board.backlogSync && board.backlogSync.skippedTotal > 0 ? (
                <BoardSyncSkipped
                    backlogSync={board.backlogSync}
                    boardsDictionary={boardsDictionary}
                />
            ) : null}
            {hasCardOnBoard ? null : (
                <BoardBacklogEmpty
                    board={board}
                    boardsDictionary={boardsDictionary}
                    cardHref={cardHref}
                    notReady={grouped.notReady}
                    syncAction={syncButton}
                />
            )}
            <section aria-label={boardsDictionary.board.columnsLabel}>
                {view === "list" ? (
                    <BoardListView
                        boardsDictionary={boardsDictionary}
                        canPrioritize={canPrioritize}
                        canTrigger={canTrigger && board.executor !== null}
                        cardHref={cardHref}
                        columns={grouped.columns}
                        notReady={notReady}
                        onMove={onMove}
                        onReorder={onReorder}
                    />
                ) : (
                    <BoardColumns
                        boardsDictionary={boardsDictionary}
                        canPrioritize={canPrioritize}
                        canTrigger={canTrigger && board.executor !== null}
                        cardHref={cardHref}
                        columns={grouped.columns}
                        notReady={notReady}
                        onMove={onMove}
                        onNewDraft={onNewDraft}
                        onReorder={onReorder}
                        renderRunControls={(card) => {
                            if (card.lane === "done") {
                                return null;
                            }
                            if (card.lane === "drafts") {
                                return (
                                    <DraftCardControls
                                        boardsDictionary={boardsDictionary}
                                        canApprove={canPrioritize}
                                        card={card}
                                        href={cardHref(card.slug)}
                                        isApproving={
                                            approvingSlug === card.slug
                                        }
                                        onApprove={onApproveSpec}
                                    />
                                );
                            }
                            return (
                                <CardRunControls
                                    board={board}
                                    boardsDictionary={boardsDictionary}
                                    canTrigger={canTrigger}
                                    card={card}
                                    onCommand={onRunCommand}
                                />
                            );
                        }}
                    />
                )}
            </section>
        </div>
    );
}

type BoardPageHeaderProps = {
    board: BoardViewDTO | undefined;
    runs: { running: number; queued: number };
    actions: ReactNode;
    links: ComponentProps<typeof BoardSectionNav>["links"];
    boardsDictionary: BoardsDictionary;
};

function BoardPageHeader({
    board,
    runs,
    actions,
    links,
    boardsDictionary,
}: BoardPageHeaderProps) {
    return (
        <div className="flex flex-col gap-5">
            <BoardSectionNav
                active="board"
                boardsDictionary={boardsDictionary}
                links={links}
            />
            <PageHeader
                actions={actions}
                description={
                    board ? (
                        <BoardSummaryLine
                            board={board}
                            boardsDictionary={boardsDictionary}
                            runs={runs}
                        />
                    ) : undefined
                }
                title={board?.name ?? boardsDictionary.nav.board}
            />
        </div>
    );
}

function boardPermissions(board: BoardViewDTO | undefined) {
    const role = board?.access.effectiveRole ?? null;
    return {
        canPrioritize: canPrioritizeCards(role),
        canTrigger: canTriggerStages(role),
    };
}

/** The "New spec" entry points, the dialog behind them and approving a draft from its card. */
function useSpecDrafts({
    boardId,
    board,
    canTrigger,
    boardsDictionary,
    cardHref,
}: {
    boardId: string;
    board: BoardViewDTO | undefined;
    canTrigger: boolean;
    boardsDictionary: BoardsDictionary;
    cardHref: (slug: string) => string;
}) {
    const router = useRouter();
    const [isOpen, setIsOpen] = useState(false);
    const { approveSpecMutation } = useSpecDraftCrud(boardId);
    const open = canTrigger ? () => setIsOpen(true) : undefined;

    return {
        open,
        button: open ? (
            <Button
                icon={<PlusIcon aria-hidden />}
                onClick={open}
                type="button"
            >
                {boardsDictionary.drafts.newSpec.open}
            </Button>
        ) : null,
        dialog:
            board && canTrigger ? (
                <NewSpecDialog
                    board={board}
                    boardsDictionary={boardsDictionary}
                    onCreated={(slug) => {
                        setIsOpen(false);
                        router.push(cardHref(slug));
                    }}
                    onOpenChange={setIsOpen}
                    open={isOpen}
                />
            ) : null,
        approvingSlug: approveSpecMutation.isPending
            ? (approveSpecMutation.variables?.slug ?? null)
            : null,
        approve: (card: CardDTO) => approveSpecMutation.mutate(card),
    };
}

/** The header button, the confirmation behind it and the resume the banner calls. */
function useDispatchPauseControls({
    boardId,
    board,
    cards,
    boardsDictionary,
}: {
    boardId: string;
    board: BoardViewDTO | undefined;
    cards: CardDTO[];
    boardsDictionary: BoardsDictionary;
}) {
    const { pauseDispatchesMutation, resumeDispatchesMutation } =
        useBoardCrud();
    const [isOpen, setIsOpen] = useState(false);
    const canPause = canPauseDispatches(board?.access.effectiveRole ?? null);

    return {
        canPause,
        isResuming: resumeDispatchesMutation.isPending,
        resume: () => resumeDispatchesMutation.mutate(boardId),
        button:
            board && canPause && !board.dispatchPause ? (
                <Button
                    icon={<PauseIcon aria-hidden />}
                    onClick={() => setIsOpen(true)}
                    type="button"
                    variant="outline"
                >
                    {boardsDictionary.board.dispatchPause.pause}
                </Button>
            ) : null,
        dialog: canPause ? (
            <PauseDispatchesDialog
                boardsDictionary={boardsDictionary}
                isPending={pauseDispatchesMutation.isPending}
                onCancel={() => setIsOpen(false)}
                onConfirm={(stopRuns) =>
                    pauseDispatchesMutation.mutate(
                        { id: boardId, stopRuns },
                        { onSuccess: () => setIsOpen(false) }
                    )
                }
                open={isOpen}
                runningCount={countRuns(cards).running}
            />
        ) : null,
    };
}

function headerActions({
    viewToggle,
    newSpecButton,
    syncButton,
    pauseButton,
    hasCardOnBoard,
}: {
    viewToggle: ReactNode;
    newSpecButton: ReactNode;
    syncButton: ReactNode;
    pauseButton: ReactNode;
    hasCardOnBoard: boolean;
}): ReactNode {
    const sync = hasCardOnBoard ? syncButton : null;
    if (!(viewToggle || newSpecButton || sync || pauseButton)) {
        return null;
    }
    return (
        <div className="flex flex-wrap items-center gap-2">
            {viewToggle}
            {sync}
            {pauseButton}
            {newSpecButton}
        </div>
    );
}

export function BoardClient({ initialView }: { initialView: BoardViewMode }) {
    const params = useParams<{ id: string }>();
    const id = typeof params.id === "string" ? params.id : "";
    const {
        data: board,
        isLoading: isBoardLoading,
        error: boardError,
    } = useFindBoardById(id);
    const {
        data: cards,
        isLoading: areCardsLoading,
        error: cardsError,
    } = useListBoardCards(id);
    const { syncMutation, reorderMutation, moveMutation } =
        useBoardCardCrud(id);
    const [announcement, setAnnouncement] = useState("");
    const [view, setView] = useState(initialView);
    const { dictionary, locale } = getDictionary();
    const routes = COMMON_ROUTES(dictionary, locale);
    const boardsDictionary = dictionary.apps.app.pages.common.boards;
    const boardCopy = boardsDictionary.board;

    const error = boardError ?? cardsError;
    const loadError = error
        ? handleClientError(new FormattedError(error, locale))
        : null;
    const isLoading = isBoardLoading || areCardsLoading;

    const { canPrioritize, canTrigger } = boardPermissions(board);
    const pauseControls = useDispatchPauseControls({
        boardId: id,
        board,
        cards,
        boardsDictionary,
    });
    const { requestTrigger, onCommand, dialogs } = useStageRunDialogs({
        boardId: id,
        board,
        cards,
        boardsDictionary,
        onAnnounce: setAnnouncement,
    });
    const grouped = useMemo(
        () => (board ? groupCardsByColumn(cards, board.config) : null),
        [board, cards]
    );
    const hasCardOnBoard = grouped ? boardHasCard(grouped) : false;
    const cardHref = (slug: string) => routes.boards.card(id, slug).url;
    const specDrafts = useSpecDrafts({
        boardId: id,
        board,
        canTrigger,
        boardsDictionary,
        cardHref,
    });

    const changeView = (next: BoardViewMode) => {
        setView(next);
        storeBoardViewMode(next);
    };

    const syncButton = canPrioritize ? (
        <BoardSyncButton
            boardsDictionary={boardsDictionary}
            isPending={syncMutation.isPending}
            onSync={() => syncMutation.mutate()}
        />
    ) : null;

    const moveCard = (card: CardDTO, { column, target }: MoveDestination) => {
        if (target.lane === "stage") {
            requestTrigger(card, target.stageKey, "drag");
            return;
        }
        moveMutation.mutate(
            { card, target },
            {
                onSuccess: () =>
                    setAnnouncement(
                        fillMessage(boardCopy.card.moved, {
                            title: card.title,
                            column: boardColumnTitle(column, boardsDictionary),
                        })
                    ),
            }
        );
    };

    const reorderCard = (card: CardDTO, slugs: string[], index: number) =>
        reorderMutation.mutate(slugs, {
            onSuccess: () =>
                setAnnouncement(
                    fillMessage(boardCopy.card.reordered, {
                        title: card.title,
                        position: index + 1,
                    })
                ),
        });

    return (
        <>
            <Header
                breadcrumbs={[
                    {
                        label: routes.boards.list.label,
                        href: routes.boards.list.url,
                    },
                ]}
                page={board?.name ?? boardsDictionary.nav.board}
            />
            <Container
                header={
                    <BoardPageHeader
                        actions={headerActions({
                            viewToggle: hasCardOnBoard ? (
                                <BoardViewToggle
                                    boardsDictionary={boardsDictionary}
                                    onChange={changeView}
                                    value={view}
                                />
                            ) : null,
                            newSpecButton: specDrafts.button,
                            syncButton,
                            pauseButton: pauseControls.button,
                            hasCardOnBoard,
                        })}
                        board={board}
                        boardsDictionary={boardsDictionary}
                        links={{
                            board: routes.boards.detail(id).url,
                            cycles: routes.boards.cycles(id).url,
                            discoveries: routes.boards.discoveries(id).url,
                            members: routes.boards.members(id).url,
                            credentials: routes.boards.credentials(id).url,
                            activity: activityLinkFor(
                                board,
                                routes.boards.activity(id).url
                            ),
                            settings: routes.boards.settings(id).url,
                        }}
                        runs={countRuns(cards)}
                    />
                }
                loadError={
                    loadError ??
                    (board || isLoading ? null : boardCopy.loadError)
                }
                loading={isLoading}
            >
                {board && grouped ? (
                    <BoardScreen
                        announcement={announcement}
                        approvingSlug={specDrafts.approvingSlug}
                        board={board}
                        boardsDictionary={boardsDictionary}
                        canPause={pauseControls.canPause}
                        canPrioritize={canPrioritize}
                        canTrigger={canTrigger}
                        cardHref={cardHref}
                        credentialsHref={routes.boards.credentials(id).url}
                        grouped={grouped}
                        isResuming={pauseControls.isResuming}
                        onApproveSpec={specDrafts.approve}
                        onMove={moveCard}
                        onNewDraft={specDrafts.open}
                        onReorder={reorderCard}
                        onResume={pauseControls.resume}
                        onRunCommand={onCommand}
                        syncButton={syncButton}
                        view={view}
                    />
                ) : null}
            </Container>
            {dialogs}
            {specDrafts.dialog}
            {pauseControls.dialog}
        </>
    );
}
