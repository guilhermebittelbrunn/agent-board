"use client";

import { Button } from "@repo/design-system/components/ui/button";
import { getDictionary } from "@repo/internationalization/client";
import {
    type CardFilter,
    type ColumnColor,
    canPauseDispatches,
    canPrioritizeCards,
    canTriggerStages,
    isCardFilterActive,
    pullRequestRequiresChecks,
    resolveColumnColors,
} from "@repo/kanban-contract";
import type { BoardViewDTO, CardDTO } from "@repo/sdk/src/types";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import { PauseIcon, PlusIcon, TriangleAlertIcon } from "lucide-react";
import Link from "next/link";
import { useParams, usePathname, useSearchParams } from "next/navigation";
import { type ReactNode, useCallback, useMemo, useState } from "react";
import { Container } from "@/shared/components/ui/Container";
import { useMyAccount } from "@/shared/hooks/useMyAccount";
import type { BoardViewMode } from "@/shared/lib/boardViewMode";
import { storeBoardViewMode } from "@/shared/lib/boardViewPreference";
import { COMMON_ROUTES } from "../../../../paths";
import { BacklogAuditNotice } from "../../(components)/BacklogAuditNotice";
import { BoardAnnouncer } from "../../(components)/BoardAnnouncer";
import { BoardBacklogEmpty } from "../../(components)/BoardBacklogEmpty";
import { BoardBreadcrumb } from "../../(components)/BoardBreadcrumb";
import { BoardCardFilters } from "../../(components)/BoardCardFilters";
import { BoardColumns } from "../../(components)/BoardColumns";
import { BoardDispatchPauseBanner } from "../../(components)/BoardDispatchPauseBanner";
import { BoardListView } from "../../(components)/BoardListView";
import { BoardSearchTrigger } from "../../(components)/BoardSearchTrigger";
import { BoardSyncButton } from "../../(components)/BoardSyncButton";
import { BoardSyncSkipped } from "../../(components)/BoardSyncSkipped";
import { BoardViewToggle } from "../../(components)/BoardViewToggle";
import {
    boardCardFilterHref,
    parseBoardCardFilter,
} from "../../(components)/boardCardFilterParams";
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
import {
    type CardCycleLink,
    cardCycleMark,
    pausedCycleIds,
    pendingCycleBySlug,
} from "../../(components)/cardCycleMark";
import { cycleFilterOptions } from "../../(components)/cardFilterCycles";
import { DraftCardControls } from "../../(components)/DraftCardControls";
import { filterGroupedBoard } from "../../(components)/filterGroupedBoard";
import {
    hasCardOnBoard as boardHasCard,
    type GroupedBoard,
    groupCardsByColumn,
} from "../../(components)/groupCardsByColumn";
import { countRuns } from "../../(components)/hasActiveRun";
import { NewSpecDialogHost } from "../../(components)/NewSpecDialogHost";
import type { NotReadyActions } from "../../(components)/NotReadyCards";
import { PauseDispatchesDialog } from "../../(components)/PauseDispatchesDialog";
import { StageRunDialogs } from "../../(components)/StageRunDialogs";
import { useCardDiscardDialogs } from "../../(components)/useCardDiscardDialogs";
import { useStageRunDialogs } from "../../(components)/useStageRunDialogs";
import { useBoardCardCrud } from "../../(hooks)/useBoardCardCrud";
import { useBoardCrud } from "../../(hooks)/useBoardCrud";
import { useFindBoardById } from "../../(hooks)/useFindBoardById";
import { useListBoardCards } from "../../(hooks)/useListBoardCards";
import { useListBoardCycles } from "../../(hooks)/useListBoardCycles";
import { useSpecDraftCrud } from "../../(hooks)/useSpecDraftCrud";
import { useBoardAnnouncerStore } from "../../(stores)/boardAnnouncerStore";
import { useStageRunDialogStore } from "../../(stores)/stageRunDialogStore";

type BoardScreenProps = {
    view: BoardViewMode;
    board: BoardViewDTO;
    grouped: GroupedBoard;
    /** `grouped` after the filter; the same object while no filter is on. */
    visible: GroupedBoard;
    filterActive: boolean;
    filterBar: ReactNode;
    columnColors: Record<string, ColumnColor>;
    canPrioritize: boolean;
    canTrigger: boolean;
    currentUserId: string | undefined;
    canPause: boolean;
    isResuming: boolean;
    onResume: () => void;
    syncButton: ReactNode;
    boardsDictionary: BoardsDictionary;
    cardHref: (slug: string) => string;
    cycleLinkOf: (card: CardDTO) => CardCycleLink | null;
    credentialsHref: string;
    onMove: (card: CardDTO, destination: MoveDestination) => void;
    onReorder: (card: CardDTO, slugs: string[], index: number) => void;
    onRunCommand: (card: CardDTO, command: CardRunCommand) => void;
    approvingSlug: string | null;
    onApproveSpec: (card: CardDTO) => void;
    startingSlug: string | null;
    /** Absent for who cannot trigger a stage. */
    onToggleStart?: (card: CardDTO, enabled: boolean) => void;
    /** Absent for who cannot start a spec draft. */
    onNewDraft?: () => void;
    /** Absent for who cannot trigger a stage. */
    onDiscard?: (card: CardDTO, initialReason?: string) => void;
    onDiscardAll?: (cards: CardDTO[], initialReason?: string) => void;
    onReopen?: (card: CardDTO) => void;
};

function BoardScreen({
    view,
    board,
    grouped,
    visible,
    filterActive,
    filterBar,
    columnColors,
    canPrioritize,
    canTrigger,
    currentUserId,
    canPause,
    isResuming,
    onResume,
    syncButton,
    boardsDictionary,
    cardHref,
    cycleLinkOf,
    credentialsHref,
    onMove,
    onReorder,
    onRunCommand,
    approvingSlug,
    onApproveSpec,
    startingSlug,
    onToggleStart,
    onNewDraft,
    onDiscard,
    onDiscardAll,
    onReopen,
}: BoardScreenProps) {
    const hasCardOnBoard = boardHasCard(grouped);
    const renderRunControls = useCallback(
        (card: CardDTO) => {
            if (card.lane === "done" || card.lane === "discarded") {
                return null;
            }
            if (card.lane === "drafts") {
                return (
                    <DraftCardControls
                        boardsDictionary={boardsDictionary}
                        canApprove={canPrioritize}
                        card={card}
                        href={cardHref(card.slug)}
                        isApproving={approvingSlug === card.slug}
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
                    currentUserId={currentUserId}
                    onCommand={onRunCommand}
                />
            );
        },
        [
            approvingSlug,
            board,
            boardsDictionary,
            canPrioritize,
            canTrigger,
            cardHref,
            currentUserId,
            onApproveSpec,
            onRunCommand,
        ]
    );
    const notReady: NotReadyActions = {
        backlog: board.config.backlog,
        canApprove: canPrioritize,
        approvingSlug,
        onApprove: onApproveSpec,
        onDiscard,
        onDiscardAll,
        startingSlug,
        onToggleStart,
    };

    return (
        <div className="flex w-full min-w-0 flex-col gap-6">
            <BoardAnnouncer />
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
            {canPrioritize ? (
                <BacklogAuditNotice
                    board={board}
                    boardsDictionary={boardsDictionary}
                    canTrigger={canTrigger}
                    cardHref={cardHref}
                    credentialsHref={credentialsHref}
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
            {hasCardOnBoard ? filterBar : null}
            <section aria-label={boardsDictionary.board.columnsLabel}>
                {view === "list" ? (
                    <BoardListView
                        boardsDictionary={boardsDictionary}
                        canPrioritize={canPrioritize}
                        canTrigger={canTrigger && board.executor !== null}
                        cardHref={cardHref}
                        columnColors={columnColors}
                        columns={visible.columns}
                        config={board.config}
                        cycleLinkOf={cycleLinkOf}
                        filterActive={filterActive}
                        notReady={notReady}
                        onDiscard={onDiscard}
                        onMove={onMove}
                        onReopen={onReopen}
                        onReorder={onReorder}
                    />
                ) : (
                    <BoardColumns
                        boardsDictionary={boardsDictionary}
                        canPrioritize={canPrioritize}
                        canTrigger={canTrigger && board.executor !== null}
                        cardHref={cardHref}
                        columnColors={columnColors}
                        columns={visible.columns}
                        config={board.config}
                        cycleLinkOf={cycleLinkOf}
                        filterActive={filterActive}
                        notReady={notReady}
                        onDiscard={onDiscard}
                        onMove={onMove}
                        onNewDraft={onNewDraft}
                        onReopen={onReopen}
                        onReorder={onReorder}
                        renderRunControls={renderRunControls}
                    />
                )}
            </section>
        </div>
    );
}

type BoardPageHeaderProps = {
    board: BoardViewDTO | undefined;
    boardId: string;
    actions: ReactNode;
    boardsDictionary: BoardsDictionary;
};

function BoardPageHeader({
    board,
    boardId,
    actions,
    boardsDictionary,
}: BoardPageHeaderProps) {
    return (
        <div className="flex flex-col gap-3">
            <h1 className="sr-only">
                {board?.name ?? boardsDictionary.nav.board}
            </h1>
            <BoardBreadcrumb boardId={boardId} boardName={board?.name} />
            <div className="flex items-center gap-2 2xl:grid 2xl:grid-cols-[minmax(0,1fr)_minmax(0,24rem)_minmax(0,1fr)]">
                <div className="hidden 2xl:block" />
                <div className="flex min-w-0 flex-1 2xl:justify-center">
                    <BoardSearchTrigger boardsDictionary={boardsDictionary} />
                </div>
                <div className="flex shrink-0 items-center gap-2 2xl:justify-end">
                    {actions}
                </div>
            </div>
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

/** The "New spec" entry points and approving a draft from its card; the dialog is `NewSpecDialogHost`. */
function useSpecDrafts({
    boardId,
    canTrigger,
    boardsDictionary,
}: {
    boardId: string;
    canTrigger: boolean;
    boardsDictionary: BoardsDictionary;
}) {
    const openNewSpec = useStageRunDialogStore((state) => state.openNewSpec);
    const { approveSpecMutation } = useSpecDraftCrud(boardId);
    const { mutate: approveSpec } = approveSpecMutation;
    const open = canTrigger ? openNewSpec : undefined;
    const approve = useCallback(
        (card: CardDTO) => approveSpec(card),
        [approveSpec]
    );

    return {
        open,
        button: open ? (
            <Button
                aria-label={boardsDictionary.drafts.newSpec.open}
                icon={<PlusIcon aria-hidden />}
                onClick={open}
                type="button"
            >
                <span className="hidden md:inline">
                    {boardsDictionary.drafts.newSpec.open}
                </span>
            </Button>
        ) : null,
        approvingSlug: approveSpecMutation.isPending
            ? (approveSpecMutation.variables?.slug ?? null)
            : null,
        approve,
    };
}

/** Marking and undoing "start when released" from the rows of the cards that are not ready. */
function useStartOnRelease(boardId: string, canTrigger: boolean) {
    const { startOnReleaseMutation } = useBoardCardCrud(boardId);
    const { mutate, isPending, variables } = startOnReleaseMutation;
    const toggle = useCallback(
        (card: CardDTO, enabled: boolean) => mutate({ card, enabled }),
        [mutate]
    );

    return {
        toggle: canTrigger ? toggle : undefined,
        savingSlug: isPending ? (variables?.card.slug ?? null) : null,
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
    cards: CardDTO[] | undefined;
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
                    aria-label={boardsDictionary.board.dispatchPause.pause}
                    icon={<PauseIcon aria-hidden />}
                    onClick={() => setIsOpen(true)}
                    type="button"
                    variant="outline"
                >
                    <span className="hidden md:inline">
                        {boardsDictionary.board.dispatchPause.pause}
                    </span>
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
                runningCount={countRuns(cards ?? []).running}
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
        <div className="flex items-center gap-2">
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
    const { data: cycles } = useListBoardCycles(id);
    const { data: account } = useMyAccount();
    const searchParams = useSearchParams();
    const pathname = usePathname();
    const { syncMutation, reorderMutation, moveMutation } =
        useBoardCardCrud(id);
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
    const { onCommand } = useStageRunDialogs({ boardId: id, boardsDictionary });
    const requestTrigger = useStageRunDialogStore(
        (state) => state.requestTrigger
    );
    const announce = useBoardAnnouncerStore((state) => state.announce);
    const grouped = useMemo(
        () => (board ? groupCardsByColumn(cards, board.config) : null),
        [board, cards]
    );
    const hasCardOnBoard = grouped ? boardHasCard(grouped) : false;
    const filter = useMemo(
        () => parseBoardCardFilter(searchParams),
        [searchParams]
    );
    const changeFilter = (next: CardFilter) =>
        window.history.replaceState(
            null,
            "",
            boardCardFilterHref(pathname, searchParams, next)
        );
    const columnColors = useMemo(
        () =>
            board ? resolveColumnColors(board.config, board.columnColors) : {},
        [board]
    );
    const cardHref = useCallback(
        (slug: string) =>
            COMMON_ROUTES(dictionary, locale).boards.card(id, slug).url,
        [dictionary, locale, id]
    );
    const pendingCycles = useMemo(() => pendingCycleBySlug(cycles), [cycles]);
    const pausedCycles = useMemo(() => pausedCycleIds(cycles), [cycles]);
    const cycleLinkOf = useCallback(
        (card: CardDTO): CardCycleLink | null => {
            const mark = cardCycleMark(card, pendingCycles, pausedCycles);
            return mark
                ? {
                      href: COMMON_ROUTES(dictionary, locale).boards.cycle(
                          id,
                          mark.cycleId
                      ).url,
                      pending: mark.pending,
                      paused: mark.paused,
                  }
                : null;
        },
        [dictionary, locale, id, pendingCycles, pausedCycles]
    );
    const cycleIdOf = useCallback(
        (card: CardDTO) =>
            cardCycleMark(card, pendingCycles, pausedCycles)?.cycleId ?? null,
        [pendingCycles, pausedCycles]
    );
    const filtered = useMemo(
        () =>
            grouped && board
                ? filterGroupedBoard(grouped, filter, {
                      requireChecks: pullRequestRequiresChecks(board.config),
                      cycleIdOf,
                  })
                : null,
        [grouped, board, filter, cycleIdOf]
    );
    const cycleOptions = useMemo(
        () =>
            cycleFilterOptions(
                cards ?? [],
                cycles ?? [],
                cycleIdOf,
                filter.cycleIds
            ),
        [cards, cycles, cycleIdOf, filter.cycleIds]
    );
    const discardDialogs = useCardDiscardDialogs({
        board,
        boardsDictionary,
        canTrigger,
    });
    const startOnRelease = useStartOnRelease(id, canTrigger);
    const specDrafts = useSpecDrafts({
        boardId: id,
        canTrigger,
        boardsDictionary,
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
            syncedAt={board?.backlogSync?.syncedAt ?? null}
        />
    ) : null;

    const moveCard = (card: CardDTO, { column, target }: MoveDestination) => {
        if (target.lane === "stage") {
            requestTrigger({ card, stageKey: target.stageKey, kind: "drag" });
            return;
        }
        moveMutation.mutate(
            { card, target },
            {
                onSuccess: () =>
                    announce(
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
                announce(
                    fillMessage(boardCopy.card.reordered, {
                        title: card.title,
                        position: index + 1,
                    })
                ),
        });

    return (
        <>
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
                        boardId={id}
                        boardsDictionary={boardsDictionary}
                    />
                }
                loadError={
                    loadError ??
                    (board || isLoading ? null : boardCopy.loadError)
                }
                loading={isLoading}
            >
                {board && grouped && filtered ? (
                    <BoardScreen
                        approvingSlug={specDrafts.approvingSlug}
                        board={board}
                        boardsDictionary={boardsDictionary}
                        canPause={pauseControls.canPause}
                        canPrioritize={canPrioritize}
                        canTrigger={canTrigger}
                        cardHref={cardHref}
                        columnColors={columnColors}
                        credentialsHref={routes.boards.credentials(id).url}
                        currentUserId={account?.id}
                        cycleLinkOf={cycleLinkOf}
                        filterActive={isCardFilterActive(filter)}
                        filterBar={
                            <BoardCardFilters
                                boardsDictionary={boardsDictionary}
                                cycles={cycleOptions}
                                filter={filter}
                                matched={filtered.matched}
                                onChange={changeFilter}
                                total={filtered.total}
                            />
                        }
                        grouped={grouped}
                        isResuming={pauseControls.isResuming}
                        onApproveSpec={specDrafts.approve}
                        onDiscard={discardDialogs.onDiscard}
                        onDiscardAll={discardDialogs.onDiscardAll}
                        onMove={moveCard}
                        onNewDraft={specDrafts.open}
                        onReopen={discardDialogs.onReopen}
                        onReorder={reorderCard}
                        onResume={pauseControls.resume}
                        onRunCommand={onCommand}
                        onToggleStart={startOnRelease.toggle}
                        startingSlug={startOnRelease.savingSlug}
                        syncButton={syncButton}
                        view={view}
                        visible={filtered.grouped}
                    />
                ) : null}
            </Container>
            <StageRunDialogs
                board={board}
                boardId={id}
                boardsDictionary={boardsDictionary}
                cards={cards}
            />
            {pauseControls.dialog}
            {discardDialogs.dialogs}
            {board && canTrigger ? (
                <NewSpecDialogHost
                    board={board}
                    boardsDictionary={boardsDictionary}
                    cardHref={cardHref}
                />
            ) : null}
        </>
    );
}
