"use client";

import { Badge } from "@repo/design-system/components/ui/badge";
import { Card } from "@repo/design-system/components/ui/card";
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyTitle,
} from "@repo/design-system/components/ui/empty";
import { cn } from "@repo/design-system/lib/utils";
import { getDictionary } from "@repo/internationalization/client";
import {
    canPrioritizeCards,
    canTriggerStages,
    isSplitDecided,
    pullRequestRequiresChecks,
    resolveColumnColors,
} from "@repo/kanban-contract";
import type { BoardViewDTO, CardDTO } from "@repo/sdk/src/types";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import { useQueryClient } from "@tanstack/react-query";
import { GitBranch } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { type ReactNode, useContext, useState } from "react";
import { Container } from "@/shared/components/ui/Container";
import { Header } from "@/shared/components/ui/Header";
import { LoadErrorState } from "@/shared/components/ui/LoadErrorState";
import { PageHeader } from "@/shared/components/ui/PageHeader";
import { useMyAccount } from "@/shared/hooks/useMyAccount";
import { useDetailOpenMode } from "@/shared/lib/detailOpenPreference";
import { useFormatDisplayDateTime } from "@/shared/lib/formatDisplayDateTime";
import { queryKeys } from "@/shared/lib/queryKeys";
import { COMMON_ROUTES } from "../../../../../../paths";
import { ArtifactPreviewProvider } from "../../../../(components)/ArtifactPreviewProvider";
import { BacklogApproveButton } from "../../../../(components)/BacklogApproveButton";
import { boardColumnTitle } from "../../../../(components)/boardColumnTitle";
import {
    type BoardsDictionary,
    fillMessage,
} from "../../../../(components)/boardConfigIssueMessage";
import { CardActivityPanel } from "../../../../(components)/CardActivityPanel";
import { CardBranchChanges } from "../../../../(components)/CardBranchChanges";
import { CardColumnNav } from "../../../../(components)/CardColumnNav";
import { CardContentTabs } from "../../../../(components)/CardContentTabs";
import { CardDeliveryRevert } from "../../../../(components)/CardDeliveryRevert";
import { CardDiscardBanner } from "../../../../(components)/CardDiscardBanner";
import { CardNextStep } from "../../../../(components)/CardNextStep";
import { CardPendingQuestions } from "../../../../(components)/CardPendingQuestions";
import { CardPullRequest } from "../../../../(components)/CardPullRequest";
import {
    type CardRunCommand,
    CardRunControls,
} from "../../../../(components)/CardRunControls";
import { CardSensitiveChanges } from "../../../../(components)/CardSensitiveChanges";
import { CardStageResults } from "../../../../(components)/CardStageResults";
import { CardTurnBadge } from "../../../../(components)/CardTurnBadge";
import { blockerMessage } from "../../../../(components)/cardBlockerMessage";
import {
    columnColorClass,
    columnColorOf,
} from "../../../../(components)/columnColor";
import { DetailHistoryAside } from "../../../../(components)/DetailHistoryAside";
import { DetailModeSwitch } from "../../../../(components)/DetailModeSwitch";
import { DetailOverlayContext } from "../../../../(components)/detailOverlayContext";
import {
    EmbeddedDetail,
    routeParamOf,
} from "../../../../(components)/EmbeddedDetail";
import { githubFileUrl } from "../../../../(components)/githubFileUrl";
import { groupCardsByColumn } from "../../../../(components)/groupCardsByColumn";
import { SpecDraftDetail } from "../../../../(components)/SpecDraftDetail";
import { SpecMarkdown } from "../../../../(components)/SpecMarkdown";
import { SpecStatusBadge } from "../../../../(components)/SpecStatusBadge";
import { SplitResultList } from "../../../../(components)/SplitResultList";
import { StageRunDialogs } from "../../../../(components)/StageRunDialogs";
import { StartOnReleaseControl } from "../../../../(components)/StartOnReleaseControl";
import { shortSha } from "../../../../(components)/shortSha";
import { useStageRunDialogs } from "../../../../(components)/useStageRunDialogs";
import { useBoardCardCrud } from "../../../../(hooks)/useBoardCardCrud";
import { useFindBoardById } from "../../../../(hooks)/useFindBoardById";
import { useFindBoardCardBySlug } from "../../../../(hooks)/useFindBoardCardBySlug";
import { useFindCardSpecBySlug } from "../../../../(hooks)/useFindCardSpecBySlug";
import { useSpecDraftCrud } from "../../../../(hooks)/useSpecDraftCrud";
import { CardDetailSkeleton, SpecSkeleton } from "./CardDetailSkeleton";

type CardSectionProps = {
    board: BoardViewDTO;
    card: CardDTO;
    boardsDictionary: BoardsDictionary;
};

function columnOfCard(board: BoardViewDTO, card: CardDTO) {
    const { columns } = groupCardsByColumn([card], board.config);
    return columns.find((grouped) => grouped.cards.length > 0)?.column;
}

function columnTitleOf(
    board: BoardViewDTO,
    card: CardDTO,
    boardsDictionary: BoardsDictionary
): string {
    const column = columnOfCard(board, card);
    return column
        ? boardColumnTitle(column, boardsDictionary)
        : boardsDictionary.board.notReady.title;
}

function ColumnChip({ board, card, boardsDictionary }: CardSectionProps) {
    const column = columnOfCard(board, card);
    const color = column
        ? columnColorOf(
              column.id,
              resolveColumnColors(board.config, board.columnColors)
          )
        : null;
    return (
        <span
            className={cn(
                "w-fit rounded-md",
                color && "px-2 py-0.5 font-medium text-[13px]",
                columnColorClass(color)
            )}
        >
            {columnTitleOf(board, card, boardsDictionary)}
        </span>
    );
}

const LINK_CLASS =
    "text-signal underline-offset-2 transition-colors hover:underline";

function AsidePanel({
    title,
    children,
}: {
    title: string;
    children: ReactNode;
}) {
    return (
        <Card className="gap-3 p-4">
            <h2 className="font-semibold text-sm tracking-tight">{title}</h2>
            {children}
        </Card>
    );
}

/** State, column and branch under the page title; a draft shows its own strip instead. */
function CardHeaderMeta({ board, card, boardsDictionary }: CardSectionProps) {
    const cardCopy = boardsDictionary.board.card;
    return (
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-0.5">
            {card.doneBySync ? (
                <Badge dot variant="success">
                    {cardCopy.doneBySync}
                </Badge>
            ) : (
                <CardTurnBadge
                    boardsDictionary={boardsDictionary}
                    card={card}
                    requireChecks={pullRequestRequiresChecks(board.config)}
                />
            )}
            {card.orphan ? (
                <Badge variant="outline">{cardCopy.orphan}</Badge>
            ) : null}
            <span className="inline-flex items-center gap-1.5">
                {boardsDictionary.cardDetail.inColumnLabel}
                <ColumnChip
                    board={board}
                    boardsDictionary={boardsDictionary}
                    card={card}
                />
            </span>
            {card.branch ? (
                <span className="inline-flex min-w-0 items-center gap-1">
                    <GitBranch aria-hidden className="size-3.5 shrink-0" />
                    <span
                        className="break-all font-mono text-xs"
                        translate="no"
                    >
                        {card.branch}
                    </span>
                </span>
            ) : null}
        </span>
    );
}

/** Why the card stopped and the run buttons; hidden when there is nothing to say or do. */
function CardRunRow({
    board,
    card,
    boardsDictionary,
    onRunCommand,
}: CardSectionProps & {
    onRunCommand: (card: CardDTO, command: CardRunCommand) => void;
}) {
    const { data: account } = useMyAccount();
    if (card.doneBySync) {
        return null;
    }
    return (
        <div className="not-has-[button,p,span]:hidden">
            <CardRunControls
                board={board}
                boardsDictionary={boardsDictionary}
                canTrigger={canTriggerStages(board.access.effectiveRole)}
                card={card}
                currentUserId={account?.id}
                inline
                onCommand={onRunCommand}
                showOrphan={false}
                showState={false}
            />
        </div>
    );
}

function CardDetails({
    board,
    card,
    boardsDictionary,
    credentialsHref,
}: CardSectionProps & { credentialsHref: string }) {
    const detailCopy = boardsDictionary.cardDetail;
    const formatDateTime = useFormatDisplayDateTime();
    const { approveSpecMutation } = useSpecDraftCrud(board.id);
    const { startOnReleaseMutation } = useBoardCardCrud(board.id);
    const blockers = card.lane === "tasks" ? card.blockers : [];
    const specUrl = githubFileUrl(
        board.repository.owner,
        board.repository.name,
        card.spec.ref ?? board.config.baseBranch,
        card.spec.path
    );

    return (
        <AsidePanel title={detailCopy.details}>
            <CardNextStep
                boardsDictionary={boardsDictionary}
                card={card}
                config={board.config}
                credentialsHref={credentialsHref}
            />
            <dl className="grid grid-cols-[5.5rem_minmax(0,1fr)] gap-x-3 gap-y-2.5 text-sm">
                <dt className="text-muted-foreground">{detailCopy.column}</dt>
                <dd>
                    <ColumnChip
                        board={board}
                        boardsDictionary={boardsDictionary}
                        card={card}
                    />
                </dd>
                <dt className="text-muted-foreground">{detailCopy.branch}</dt>
                <dd
                    className="break-all font-mono text-xs leading-5"
                    translate="no"
                >
                    {card.branch ?? boardsDictionary.wizard.rules.none}
                </dd>
                {isSplitDecided(card) ? null : (
                    <>
                        <dt className="text-muted-foreground">
                            {detailCopy.spec}
                        </dt>
                        <dd className="flex min-w-0 flex-col items-start gap-1">
                            <a
                                className={`break-all font-mono text-xs leading-5 ${LINK_CLASS}`}
                                href={specUrl}
                                rel="noreferrer noopener"
                                target="_blank"
                                translate="no"
                            >
                                {card.spec.path}
                            </a>
                            {card.orphan ? null : (
                                <SpecStatusBadge
                                    boardsDictionary={boardsDictionary}
                                    status={card.spec.status}
                                />
                            )}
                        </dd>
                    </>
                )}
                {blockers.length > 0 ? (
                    <>
                        <dt className="text-muted-foreground">
                            {detailCopy.blockers}
                        </dt>
                        <dd>
                            <ul
                                className="flex flex-col gap-1.5"
                                id={`card-blockers-${card.slug}`}
                            >
                                {blockers.map((blocker) => (
                                    <li
                                        className="flex flex-col gap-0.5"
                                        key={`${blocker.reason}-${"slug" in blocker ? blocker.slug : ""}`}
                                    >
                                        <span>
                                            {blockerMessage(
                                                blocker,
                                                boardsDictionary
                                            )}
                                        </span>
                                        {blocker.reason ===
                                            "frontmatter_invalid" &&
                                        blocker.error.message ? (
                                            <code className="break-words font-mono text-muted-foreground text-xs">
                                                {blocker.error.message}
                                            </code>
                                        ) : null}
                                    </li>
                                ))}
                            </ul>
                        </dd>
                    </>
                ) : null}
                {card.specApproval ? (
                    <>
                        <dt className="text-muted-foreground">
                            {detailCopy.approval}
                        </dt>
                        <dd>
                            {fillMessage(
                                boardsDictionary.drafts.detail.approvedBy,
                                {
                                    login: card.specApproval.login,
                                    date: formatDateTime(card.specApproval.at),
                                }
                            )}
                        </dd>
                    </>
                ) : null}
            </dl>
            <StartOnReleaseControl
                boardsDictionary={boardsDictionary}
                card={card}
                isSaving={startOnReleaseMutation.isPending}
                onToggle={
                    canTriggerStages(board.access.effectiveRole)
                        ? (target, enabled) =>
                              startOnReleaseMutation.mutate({
                                  card: target,
                                  enabled,
                              })
                        : undefined
                }
                showHint
            />
            <BacklogApproveButton
                backlog={board.config.backlog}
                boardsDictionary={boardsDictionary}
                canApprove={canPrioritizeCards(board.access.effectiveRole)}
                card={card}
                isApproving={approveSpecMutation.isPending}
                onApprove={(target) => approveSpecMutation.mutate(target)}
                reasonId={`card-blockers-${card.slug}`}
            />
        </AsidePanel>
    );
}

function SpecSection({ board, card, boardsDictionary }: CardSectionProps) {
    const { locale } = getDictionary();
    const detailCopy = boardsDictionary.cardDetail;
    const {
        data: spec,
        isLoading,
        error,
    } = useFindCardSpecBySlug(board.id, card.slug);

    if (isLoading) {
        return <SpecSkeleton />;
    }
    if (error || !spec) {
        return (
            <LoadErrorState
                message={
                    error
                        ? handleClientError(new FormattedError(error, locale))
                        : detailCopy.specLoadError
                }
            />
        );
    }
    if (spec.content === null) {
        return (
            <Empty className="border border-border border-dashed">
                <EmptyHeader>
                    <EmptyTitle>{detailCopy.specMissing}</EmptyTitle>
                    <EmptyDescription>
                        {fillMessage(detailCopy.specMissingHint, {
                            path: spec.path,
                            ref: spec.ref,
                        })}
                    </EmptyDescription>
                </EmptyHeader>
            </Empty>
        );
    }

    return (
        <Card className="gap-5 p-4 sm:p-6">
            <span
                className="break-all font-mono text-muted-foreground text-xs"
                translate="no"
            >
                {spec.path}{" "}
                {fillMessage(detailCopy.specAt, {
                    ref: spec.ref,
                    sha: shortSha(spec.sha ?? ""),
                })}
            </span>
            <SpecMarkdown
                content={spec.content}
                links={{
                    owner: board.repository.owner,
                    name: board.repository.name,
                    ref: spec.ref,
                    documentPath: spec.path,
                }}
            />
        </Card>
    );
}

/**
 * A card in Drafts gets the spec draft layout; every other card reads as a document: run
 * controls, questions and the timeline in the main column, pull request and facts aside.
 */
function CardPageBody({
    board,
    card,
    boardsDictionary,
    embedded,
    onDiscarded,
    onRunCommand,
}: CardSectionProps & {
    embedded: boolean;
    onRunCommand: (card: CardDTO, command: CardRunCommand) => void;
    onDiscarded: () => void;
}) {
    const { dictionary, locale } = getDictionary();
    const mode = useDetailOpenMode();
    const [splitRequested, setSplitRequested] = useState(false);
    const sideBySide = embedded && mode === "modal";
    let activityPlacement: "aside" | "stacked" | "side" = "aside";
    if (sideBySide) {
        activityPlacement = "side";
    } else if (embedded) {
        activityPlacement = "stacked";
    }
    const questions = (
        <CardPendingQuestions
            board={board}
            boardsDictionary={boardsDictionary}
            card={card}
        />
    );
    const activity = (
        <CardActivityPanel
            board={board}
            boardsDictionary={boardsDictionary}
            card={card}
            placement={activityPlacement}
        />
    );
    const history = (
        <>
            <CardBranchChanges
                board={board}
                boardsDictionary={boardsDictionary}
                card={card}
            />
            {activity}
        </>
    );
    const sideLayout =
        "md:grid md:grid-cols-[minmax(0,1fr)_auto] md:items-start";
    if (card.lane === "drafts") {
        const draft = (
            <SpecDraftDetail
                activity={sideBySide ? undefined : activity}
                board={board}
                boardsDictionary={boardsDictionary}
                card={card}
                embedded={embedded}
                onDiscarded={onDiscarded}
                onRunCommand={onRunCommand}
                onSplit={() => setSplitRequested(true)}
                questions={questions}
            />
        );
        return sideBySide ? (
            <div className={cn("flex flex-col gap-6", sideLayout, "md:gap-6")}>
                {draft}
                <DetailHistoryAside>{activity}</DetailHistoryAside>
            </div>
        ) : (
            draft
        );
    }
    const main = (
        <div className="flex min-w-0 flex-col gap-6">
            <CardStageResults
                boardsDictionary={boardsDictionary}
                card={card}
                config={board.config}
            />
            {card.discard ? (
                <CardDiscardBanner
                    board={board}
                    boardsDictionary={boardsDictionary}
                    card={card}
                />
            ) : null}
            <CardSensitiveChanges
                boardId={board.id}
                boardsDictionary={boardsDictionary}
                card={card}
            />
            <CardDetails
                board={board}
                boardsDictionary={boardsDictionary}
                card={card}
                credentialsHref={
                    COMMON_ROUTES(dictionary, locale).boards.credentials(
                        board.id
                    ).url
                }
            />
            <CardPullRequest
                board={board}
                boardsDictionary={boardsDictionary}
                card={card}
            />
            <CardDeliveryRevert
                board={board}
                boardsDictionary={boardsDictionary}
                card={card}
            />
            {card.doneBySync ? (
                <p className="max-w-[70ch] text-muted-foreground text-sm">
                    {boardsDictionary.cardDetail.doneBySync}
                </p>
            ) : null}
            {questions}
            <CardContentTabs
                board={board}
                boardsDictionary={boardsDictionary}
                card={card}
                task={
                    card.split && isSplitDecided(card) ? (
                        <SplitResultList
                            boardId={board.id}
                            boardsDictionary={boardsDictionary}
                            focusTitle={splitRequested}
                            split={card.split}
                        />
                    ) : (
                        <SpecSection
                            board={board}
                            boardsDictionary={boardsDictionary}
                            card={card}
                        />
                    )
                }
            />
        </div>
    );
    if (sideBySide) {
        return (
            <div className={cn("flex flex-col gap-6", sideLayout, "md:gap-6")}>
                {main}
                <DetailHistoryAside>
                    <div className="flex flex-col gap-6">{history}</div>
                </DetailHistoryAside>
            </div>
        );
    }
    return (
        <div
            className={cn(
                "grid w-full min-w-0 grid-cols-1 gap-6",
                !embedded &&
                    "lg:grid-cols-[minmax(0,1fr)_19rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_21rem]"
            )}
        >
            {main}
            <aside className="flex min-w-0 flex-col gap-4">{history}</aside>
        </div>
    );
}

function headerMetaOf(
    board: BoardViewDTO | undefined,
    card: CardDTO | undefined,
    boardsDictionary: BoardsDictionary
): ReactNode {
    if (!(board && card) || card.lane === "drafts") {
        return;
    }
    return (
        <CardHeaderMeta
            board={board}
            boardsDictionary={boardsDictionary}
            card={card}
        />
    );
}

function headerActionsOf(
    board: BoardViewDTO | undefined,
    card: CardDTO | undefined,
    boardsDictionary: BoardsDictionary,
    onRunCommand: (target: CardDTO, command: CardRunCommand) => void
): ReactNode {
    if (!(board && card) || card.lane === "drafts") {
        return;
    }
    return (
        <CardRunRow
            board={board}
            boardsDictionary={boardsDictionary}
            card={card}
            onRunCommand={onRunCommand}
        />
    );
}

type CardDetailClientProps = {
    embedded?: { boardId: string; slug: string };
};

export function CardDetailClient({ embedded }: CardDetailClientProps = {}) {
    const params = useParams<{ id: string; slug: string }>();
    const id = routeParamOf(embedded?.boardId, params.id);
    const slug = routeParamOf(embedded?.slug, params.slug);
    const {
        data: board,
        isLoading: isBoardLoading,
        error: boardError,
    } = useFindBoardById(id);
    const {
        data: card,
        isLoading: isCardLoading,
        error: cardError,
    } = useFindBoardCardBySlug(id, slug);
    const { dictionary, locale } = getDictionary();
    const routes = COMMON_ROUTES(dictionary, locale);
    const boardsDictionary = dictionary.apps.app.pages.common.boards;
    const detailCopy = boardsDictionary.cardDetail;

    const error = boardError ?? cardError;
    const loadError = error
        ? handleClientError(new FormattedError(error, locale))
        : null;
    const isLoading = isBoardLoading || isCardLoading;
    const title = card?.title ?? routes.boards.card(id, slug).label;
    const queryClient = useQueryClient();
    const boardCards =
        queryClient.getQueryData<CardDTO[]>(queryKeys.boards.cards(id)) ??
        (card ? [card] : []);
    const router = useRouter();
    const overlay = useContext(DetailOverlayContext);
    const { onCommand } = useStageRunDialogs({ boardId: id, boardsDictionary });

    const onDiscarded = () => {
        if (embedded && overlay) {
            overlay.close();
            return;
        }
        router.push(routes.boards.detail(id).url);
    };
    const body =
        board && card ? (
            <ArtifactPreviewProvider
                board={board}
                boardsDictionary={boardsDictionary}
                card={card}
            >
                <CardPageBody
                    board={board}
                    boardsDictionary={boardsDictionary}
                    card={card}
                    embedded={Boolean(embedded)}
                    onDiscarded={onDiscarded}
                    onRunCommand={onCommand}
                />
            </ArtifactPreviewProvider>
        ) : (
            <CardDetailSkeleton />
        );
    const shownError =
        loadError ??
        (isLoading || (board && card) ? null : detailCopy.loadError);

    if (embedded) {
        return (
            <>
                <EmbeddedDetail
                    error={shownError}
                    header={
                        <PageHeader
                            actions={headerActionsOf(
                                board,
                                card,
                                boardsDictionary,
                                onCommand
                            )}
                            description={headerMetaOf(
                                board,
                                card,
                                boardsDictionary
                            )}
                            title={title}
                        />
                    }
                    isLoading={false}
                >
                    {body}
                </EmbeddedDetail>
                <StageRunDialogs
                    board={board}
                    boardId={id}
                    boardsDictionary={boardsDictionary}
                    cards={boardCards}
                />
            </>
        );
    }

    return (
        <>
            <Header
                breadcrumbs={[
                    {
                        label: routes.boards.list.label,
                        href: routes.boards.list.url,
                    },
                    {
                        label: board?.name ?? routes.boards.detail(id).label,
                        href: routes.boards.detail(id).url,
                    },
                ]}
                page={title}
            />
            <Container
                header={
                    <PageHeader
                        actions={
                            <>
                                {headerActionsOf(
                                    board,
                                    card,
                                    boardsDictionary,
                                    onCommand
                                )}
                                <CardColumnNav
                                    boardId={id}
                                    boardsDictionary={boardsDictionary}
                                    embedded={false}
                                    slug={slug}
                                />
                                <DetailModeSwitch
                                    boardsDictionary={boardsDictionary}
                                    reopen={{
                                        target: { kind: "card", slug },
                                        href: routes.boards.card(id, slug).url,
                                        baseHref: routes.boards.detail(id).url,
                                    }}
                                />
                            </>
                        }
                        description={headerMetaOf(
                            board,
                            card,
                            boardsDictionary
                        )}
                        title={title}
                    />
                }
                loadError={shownError}
            >
                {body}
            </Container>
            <StageRunDialogs
                board={board}
                boardId={id}
                boardsDictionary={boardsDictionary}
                cards={boardCards}
            />
        </>
    );
}
